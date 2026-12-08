import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computePasswordVersion,
  createSessionToken,
  isMatchingPasswordVersion,
  verifySessionToken,
} from "../session";

describe("session token with password version", () => {
  it("creates and verifies 4-part token round-trip", () => {
    const pwv = computePasswordVersion("$2b$10$examplehashvalue123456");
    const token = createSessionToken("user_123", pwv);
    assert.equal(token.split(".").length, 4);

    const parsed = verifySessionToken(token);
    assert.deepEqual(parsed, { userId: "user_123", passwordVersion: pwv });
  });

  it("rejects expired tokens", () => {
    const pwv = computePasswordVersion("hash_a");
    const expired = createSessionToken("user_123", pwv, -1000);
    assert.equal(verifySessionToken(expired), null);
  });

  it("rejects tampered userId, expiresAt, passwordVersion, or signature", () => {
    const pwv = computePasswordVersion("hash_a");
    const token = createSessionToken("user_123", pwv);
    const [uid, exp, ver, sig] = token.split(".");

    assert.equal(verifySessionToken(`user_999.${exp}.${ver}.${sig}`), null);
    assert.equal(verifySessionToken(`${uid}.${Number(exp) + 1000}.${ver}.${sig}`), null);
    assert.equal(verifySessionToken(`${uid}.${exp}.deadbeefdeadbeef.${sig}`), null);
    assert.equal(verifySessionToken(`${uid}.${exp}.${ver}.${"0".repeat(sig.length)}`), null);
  });

  it("rejects legacy 3-part tokens", () => {
    assert.equal(verifySessionToken("user_123.9999999999999.abcdef"), null);
  });

  it("changes password version when hash changes and compares safely", () => {
    const v1 = computePasswordVersion("$2b$10$firsthash");
    const v2 = computePasswordVersion("$2b$10$secondhash");
    assert.notEqual(v1, v2);
    assert.equal(isMatchingPasswordVersion(v1, v1), true);
    assert.equal(isMatchingPasswordVersion(v1, v2), false);
    assert.equal(isMatchingPasswordVersion(v1, "short"), false);
  });
});
