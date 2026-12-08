import assert from "node:assert/strict";
import { evaluatePassword, validatePasswordPolicy } from "../passwordPolicy";

// 1. Empty password
assert.equal(evaluatePassword("", "68319033005").strengthLevel, 0);

// 2. Weak / invalid cases
assert.notEqual(validatePasswordPolicy("Abc123", "Abc123", "68319033005"), null); // too short
assert.notEqual(
  validatePasswordPolicy("A".repeat(72) + "1", "A".repeat(72) + "1", "68319033005"),
  null
); // > 72 chars
assert.notEqual(validatePasswordPolicy("Abc 1234", "Abc 1234", "68319033005"), null); // whitespace
assert.notEqual(validatePasswordPolicy("abcdefgh", "abcdefgh", "68319033005"), null); // no number
assert.notEqual(validatePasswordPolicy("12345678", "12345678", "68319033005"), null); // no letter / weak
assert.notEqual(validatePasswordPolicy("password123", "password123", "68319033005"), null); // common weak
assert.notEqual(validatePasswordPolicy("68319033005", "68319033005", "68319033005"), null); // matches studentCode
assert.notEqual(validatePasswordPolicy("Abcd12345", "Abcd12346", "68319033005"), null); // confirm mismatch

assert.equal(evaluatePassword("12345678").strengthLevel, 1);
assert.equal(evaluatePassword("12345678").strengthLabel, "อ่อน");

// 3. Valid "พอใช้" (level 2): lowercase + digit, 8-11 chars
const fair = evaluatePassword("proj2026", "68319033005");
assert.equal(fair.isValid, true);
assert.equal(fair.strengthLevel, 2);
assert.equal(fair.strengthLabel, "พอใช้");
assert.equal(validatePasswordPolicy("proj2026", "proj2026", "68319033005"), null);

// 4. Valid "ดี" (level 3): upper + lower + digit
const good = evaluatePassword("Proj2026", "68319033005");
assert.equal(good.isValid, true);
assert.equal(good.strengthLevel, 3);
assert.equal(good.strengthLabel, "ดี");
assert.equal(validatePasswordPolicy("Proj2026", "Proj2026", "68319033005"), null);

// 5. Valid "แข็งแรงมาก" (level 4): upper + lower + digit + special / 12+ chars
const strong = evaluatePassword("Proj@2026!Ok", "68319033005");
assert.equal(strong.isValid, true);
assert.equal(strong.strengthLevel, 4);
assert.equal(strong.strengthLabel, "แข็งแรงมาก");
assert.equal(
  validatePasswordPolicy("Proj@2026!Ok", "Proj@2026!Ok", "68319033005"),
  null
);

console.log("All passwordPolicy unit tests passed!");
