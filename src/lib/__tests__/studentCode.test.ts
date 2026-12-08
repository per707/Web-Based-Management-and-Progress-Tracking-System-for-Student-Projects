import assert from "node:assert/strict";
import {
  doesStudentMatchTrack,
  normalizeJoinCode,
  parseCurriculumCodeList,
  parseStudentCode,
  validateCurriculumCodeInput,
  validateJoinCodeFormat,
} from "../studentCode";
import { generateRandomJoinCode } from "../studentCodeServer";

// 1. User's own student ID: 68319033005 (Programmer, Year 68, PVS, Room 3, #005)
const prog = parseStudentCode("68319033005");
assert.equal(prog.ok, true);
if (prog.ok) {
  assert.equal(prog.data.entryYear, "68");
  assert.equal(prog.data.programLevel, "PVS");
  assert.equal(prog.data.curriculumCode, "31903");
  assert.equal(prog.data.majorDigits, "1903");
  assert.equal(prog.data.classroom, "3");
  assert.equal(prog.data.studentNumber, "005");
  assert.equal(prog.data.institutionalEmail, "68319033005@utc.ac.th");
  assert.equal(prog.data.defaultMajorCode, "PVS_PROG");

  assert.equal(
    doesStudentMatchTrack(prog.data, {
      level: "PVS",
      code: "PVS_PROG",
      curriculumCode: "31903",
    }),
    true
  );
  assert.equal(
    doesStudentMatchTrack(prog.data, {
      level: "PVS",
      code: "PVS_GAME",
      curriculumCode: "31905",
    }),
    false
  );
  assert.equal(
    doesStudentMatchTrack(prog.data, {
      level: "PVC",
      code: "PVC_ALL",
      curriculumCode: "21909",
    }),
    false
  );
}

// 2. PVC 21909
const pvc = parseStudentCode("68219091012");
assert.equal(pvc.ok, true);
if (pvc.ok) {
  assert.equal(pvc.data.programLevel, "PVC");
  assert.equal(pvc.data.curriculumCode, "21909");
  assert.equal(pvc.data.classroom, "1");
  assert.equal(
    doesStudentMatchTrack(pvc.data, {
      level: "PVC",
      code: "PVC_ALL",
      curriculumCode: "21909",
    }),
    true
  );
}

// 3. PVS IT (31901), Game (31905), Network (31908)
for (const [id, expectedCode, curr] of [
  ["68319011002", "PVS_TECH", "31901"],
  ["68319052007", "PVS_GAME", "31905"],
  ["68319081009", "PVS_NET", "31908"],
] as const) {
  const res = parseStudentCode(id);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.defaultMajorCode, expectedCode);
    assert.equal(res.data.curriculumCode, curr);
  }
}

// 4. Excluded MOE codes (31906 AI, 31907 VR) parse format but do NOT match our 5 tracks
for (const excludedId of ["68319061001", "68319071001"]) {
  const res = parseStudentCode(excludedId);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.defaultMajorCode, null);
    assert.equal(
      doesStudentMatchTrack(res.data, {
        level: "PVS",
        code: "PVS_PROG",
        curriculumCode: "31903",
      }),
      false
    );
  }
}

// 5. Reject level 4 (Bachelor's), non-digits, wrong lengths
assert.equal(parseStudentCode("68419033005").ok, false);
assert.equal(parseStudentCode("6831903300A").ok, false);
assert.equal(parseStudentCode("6831903300").ok, false);
assert.equal(parseStudentCode("683190330051").ok, false);

// 6. Multi-code MOE transition support (admin adds new MOE code alongside old one)
const nextYearStudent = parseStudentCode("69319102003");
assert.equal(nextYearStudent.ok, true);
if (nextYearStudent.ok) {
  assert.equal(
    doesStudentMatchTrack(nextYearStudent.data, {
      level: "PVS",
      code: "PVS_PROG",
      curriculumCode: "31903,31910",
    }),
    true
  );
}

assert.deepEqual(parseCurriculumCodeList(" 31903, 31910 ; 123 "), ["31903", "31910"]);
assert.equal(validateCurriculumCodeInput("31903, 31910").ok, true);
assert.equal(validateCurriculumCodeInput("3190").ok, false);

// 7. Join code exact case-sensitive normalization, strict format & opaque generation
assert.equal(normalizeJoinCode("  k7M2q9R4 "), "k7M2q9R4");
assert.equal(validateJoinCodeFormat("k7M2q9R4"), null);
assert.equal(validateJoinCodeFormat("A1b2C3"), null);
assert.equal(validateJoinCodeFormat("A1b2C3d4E5f6G7h8"), null);

// Reject empty, dashes (ASCII & Unicode), spaces, special chars, incomplete (<6), too long (>16)
assert.notEqual(validateJoinCodeFormat(""), null);
assert.notEqual(validateJoinCodeFormat("   "), null);
assert.notEqual(validateJoinCodeFormat("k7M2-9Q4R"), null);
assert.notEqual(validateJoinCodeFormat("k7M2\u20139Q4R"), null);
assert.notEqual(validateJoinCodeFormat("k7M2 9Q4R"), null);
assert.notEqual(validateJoinCodeFormat("A!B@C#D$"), null);

const incompleteErr = validateJoinCodeFormat("aB3x9");
assert.ok(incompleteErr && incompleteErr.includes("ไม่ครบ"));

assert.notEqual(validateJoinCodeFormat("A1b2C3d4E5f6G7h89"), null);

for (let i = 0; i < 10; i++) {
  const generated = generateRandomJoinCode();
  assert.equal(validateJoinCodeFormat(generated), null);
  assert.match(generated, /^[A-Za-z0-9]{8}$/);
  assert.match(generated, /[A-Z]/);
  assert.match(generated, /[a-z]/);
  assert.match(generated, /[0-9]/);
  assert.equal(generated.includes("-"), false);
  assert.equal(generated.includes(" "), false);
  assert.equal(/[0Oo1Il]/.test(generated), false);
}

console.log("All studentCode unit tests passed!");
