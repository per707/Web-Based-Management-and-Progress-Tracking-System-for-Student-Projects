import test from "node:test";
import assert from "node:assert/strict";
import {
  ENGLISH_TITLE_HTML_PATTERN,
  MAX_PDF_PLACEMENTS,
  MAX_PLACEMENT_TEXT_LENGTH,
  canExpertRespondToInvitation,
  canMutateDefenseScheduleOrExpert,
  canSubmitDefenseCondition,
  escapeHtml,
  isAuthorizedExpertFileStatus,
  isValidReviewAction,
  normalizeTeacherRole,
  parseBangkokDateTimeInput,
  safeDecodeFilename,
  validatePlacementsPayload,
  validateStudentMajorSelection,
  validateSubmissionWeekNumber,
  validateTermScheduleBounds,
} from "../actionGuards";

test("normalizeTeacherRole allows ADVISOR/INSTRUCTOR, defaults empty, rejects others", () => {
  assert.equal(normalizeTeacherRole(undefined), "ADVISOR");
  assert.equal(normalizeTeacherRole(""), "ADVISOR");
  assert.equal(normalizeTeacherRole("   "), "ADVISOR");
  assert.equal(normalizeTeacherRole("ADVISOR"), "ADVISOR");
  assert.equal(normalizeTeacherRole("INSTRUCTOR"), "INSTRUCTOR");
  assert.equal(normalizeTeacherRole(" INSTRUCTOR "), "INSTRUCTOR");
  assert.equal(normalizeTeacherRole("ADMIN"), null);
  assert.equal(normalizeTeacherRole("STUDENT"), null);
  assert.equal(normalizeTeacherRole("advisor"), null);
});

test("validateStudentMajorSelection validates PVC and PVS major codes", () => {
  assert.deepEqual(validateStudentMajorSelection("PVC", "PVS_PROG"), {
    ok: true,
    programLevel: "PVC",
    majorCode: "PVC_ALL",
  });
  assert.deepEqual(validateStudentMajorSelection("PVS", "PVS_PROG"), {
    ok: true,
    programLevel: "PVS",
    majorCode: "PVS_PROG",
  });
  assert.deepEqual(validateStudentMajorSelection("PVS", "PVS_NET"), {
    ok: true,
    programLevel: "PVS",
    majorCode: "PVS_NET",
  });
  assert.deepEqual(validateStudentMajorSelection("PVS", "PVS_GAME"), {
    ok: true,
    programLevel: "PVS",
    majorCode: "PVS_GAME",
  });
  assert.deepEqual(validateStudentMajorSelection("PVS", "PVS_TECH"), {
    ok: true,
    programLevel: "PVS",
    majorCode: "PVS_TECH",
  });
  assert.equal(validateStudentMajorSelection("PVS", "PVC_ALL").ok, false);
  assert.equal(validateStudentMajorSelection("PVS", "UNKNOWN").ok, false);
  assert.equal(validateStudentMajorSelection("BACHELOR", "PVS_PROG").ok, false);
});

test("validateSubmissionWeekNumber enforces positive week for TK2 and 0 for other tasks", () => {
  assert.deepEqual(validateSubmissionWeekNumber("TK2", "1"), {
    ok: true,
    weekNumber: 1,
  });
  assert.deepEqual(validateSubmissionWeekNumber("TK2", "18"), {
    ok: true,
    weekNumber: 18,
  });
  assert.equal(validateSubmissionWeekNumber("TK2", null).ok, false);
  assert.equal(validateSubmissionWeekNumber("TK2", "").ok, false);
  assert.equal(validateSubmissionWeekNumber("TK2", "0").ok, false);
  assert.equal(validateSubmissionWeekNumber("TK2", "-1").ok, false);
  assert.equal(validateSubmissionWeekNumber("TK2", "31").ok, false);
  assert.equal(validateSubmissionWeekNumber("TK2", "1abc").ok, false);

  assert.deepEqual(validateSubmissionWeekNumber("CH1", null), {
    ok: true,
    weekNumber: 0,
  });
  assert.deepEqual(validateSubmissionWeekNumber("CH1", ""), {
    ok: true,
    weekNumber: 0,
  });
  assert.deepEqual(validateSubmissionWeekNumber("CH1", "0"), {
    ok: true,
    weekNumber: 0,
  });
  assert.equal(validateSubmissionWeekNumber("CH1", "1").ok, false);
  assert.equal(validateSubmissionWeekNumber("APP_VITA", "2").ok, false);
});

test("defense mutation and condition guards protect terminal/active states", () => {
  assert.equal(canMutateDefenseScheduleOrExpert(null), true);
  assert.equal(canMutateDefenseScheduleOrExpert("WAITING_EXPERT"), true);
  assert.equal(canMutateDefenseScheduleOrExpert("EXPERT_PENDING"), true);
  assert.equal(canMutateDefenseScheduleOrExpert("EXPERT_ACCEPTED"), true);
  assert.equal(canMutateDefenseScheduleOrExpert("SCHEDULED"), true);
  assert.equal(canMutateDefenseScheduleOrExpert("REVISION_REQUIRED"), true);
  assert.equal(canMutateDefenseScheduleOrExpert("IN_PROGRESS"), false);
  assert.equal(canMutateDefenseScheduleOrExpert("PASSED"), false);
  assert.equal(canMutateDefenseScheduleOrExpert("CONDITIONAL_PASSED"), false);

  assert.equal(
    canExpertRespondToInvitation({ status: "EXPERT_PENDING", expertStatus: "PENDING" }),
    true
  );
  assert.equal(
    canExpertRespondToInvitation({ status: "EXPERT_PENDING", expertStatus: "ACCEPTED" }),
    false
  );
  assert.equal(
    canExpertRespondToInvitation({ status: "PASSED", expertStatus: "PENDING" }),
    false
  );
  assert.equal(
    canExpertRespondToInvitation({ status: "IN_PROGRESS", expertStatus: "PENDING" }),
    false
  );

  assert.equal(canSubmitDefenseCondition("CONDITIONAL_PASSED"), true);
  assert.equal(canSubmitDefenseCondition("PASSED"), false);
  assert.equal(canSubmitDefenseCondition("IN_PROGRESS"), false);
  assert.equal(canSubmitDefenseCondition(null), false);
});

test("safeDecodeFilename decodes valid strings and returns null on malformed URI", () => {
  assert.equal(safeDecodeFilename("file%20name.pdf"), "file name.pdf");
  assert.equal(safeDecodeFilename("tk1_abc_123.pdf"), "tk1_abc_123.pdf");
  assert.equal(safeDecodeFilename("%E0%A4%A"), null);
  assert.equal(safeDecodeFilename("%ZZ"), null);
});

test("ENGLISH_TITLE_HTML_PATTERN compiles cleanly under /u and /v and validates English titles", () => {
  const reU = new RegExp(ENGLISH_TITLE_HTML_PATTERN, "u");
  const reV = new RegExp(ENGLISH_TITLE_HTML_PATTERN, "v");

  for (const re of [reU, reV]) {
    assert.equal(re.test("Student Project Management System (SPMS) v2.0 - Web & Mobile"), true);
    assert.equal(re.test("AI-based IoT System: Phase 1/2 (100% Real-time)"), true);
    assert.equal(re.test("ระบบจัดการโครงงาน"), false);
    assert.equal(re.test("12345"), false);
    assert.equal(re.test(""), false);
  }
});

test("parseBangkokDateTimeInput normalizes local Bangkok timestamps consistently", () => {
  const dtLocal = parseBangkokDateTimeInput("2026-12-10T13:00");
  assert.equal(dtLocal?.toISOString(), "2026-12-10T06:00:00.000Z");

  const dtDateOnly = parseBangkokDateTimeInput("2026-12-10");
  assert.equal(dtDateOnly?.toISOString(), "2026-12-09T17:00:00.000Z");

  const dtIso = parseBangkokDateTimeInput("2026-12-10T13:00:00Z");
  assert.equal(dtIso?.toISOString(), "2026-12-10T13:00:00.000Z");

  assert.equal(parseBangkokDateTimeInput(""), null);
  assert.equal(parseBangkokDateTimeInput("not-a-date"), null);
});

test("escapeHtml escapes special HTML characters safely", () => {
  assert.equal(
    escapeHtml(`<script>alert("xss")</script> & 'name'`),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;name&#39;"
  );
  assert.equal(escapeHtml("นายกิตติพงศ์ ใจดี"), "นายกิตติพงศ์ ใจดี");
});

test("isValidReviewAction only accepts APPROVE and REQUEST_CHANGES", () => {
  assert.equal(isValidReviewAction("APPROVE"), true);
  assert.equal(isValidReviewAction("REQUEST_CHANGES"), true);
  assert.equal(isValidReviewAction("REJECT"), false);
  assert.equal(isValidReviewAction(""), false);
  assert.equal(isValidReviewAction(null), false);
});

test("isAuthorizedExpertFileStatus blocks REJECTED and NONE experts", () => {
  assert.equal(isAuthorizedExpertFileStatus("PENDING"), true);
  assert.equal(isAuthorizedExpertFileStatus("ACCEPTED"), true);
  assert.equal(isAuthorizedExpertFileStatus("REJECTED"), false);
  assert.equal(isAuthorizedExpertFileStatus("NONE"), false);
  assert.equal(isAuthorizedExpertFileStatus(null), false);
});

test("validatePlacementsPayload validates array shape, max count, object items, and text length", () => {
  assert.equal(validatePlacementsPayload([]).ok, false);
  assert.equal(validatePlacementsPayload("bad").ok, false);
  assert.equal(validatePlacementsPayload([null]).ok, false);
  assert.equal(validatePlacementsPayload([["nested"]]).ok, false);
  assert.equal(validatePlacementsPayload([{ kind: "TEXT", text: 123 }]).ok, false);
  assert.equal(
    validatePlacementsPayload([
      { kind: "TEXT", text: "a".repeat(MAX_PLACEMENT_TEXT_LENGTH + 1) },
    ]).ok,
    false
  );
  const tooMany = Array.from({ length: MAX_PDF_PLACEMENTS + 1 }, () => ({
    kind: "SIGNATURE",
  }));
  assert.equal(validatePlacementsPayload(tooMany).ok, false);
  assert.equal(
    validatePlacementsPayload([{ kind: "SIGNATURE" }, { kind: "TEXT", text: "อนุมัติ" }]).ok,
    true
  );
});

test("validateTermScheduleBounds enforces semester 1..3 and weekNumber 1..30 integers", () => {
  assert.equal(validateTermScheduleBounds(1), null);
  assert.equal(validateTermScheduleBounds(2, 18), null);
  assert.equal(validateTermScheduleBounds(3, 30), null);
  assert.notEqual(validateTermScheduleBounds(0), null);
  assert.notEqual(validateTermScheduleBounds(4), null);
  assert.notEqual(validateTermScheduleBounds(1.5), null);
  assert.notEqual(validateTermScheduleBounds(9999999999), null);
  assert.notEqual(validateTermScheduleBounds(1, 0), null);
  assert.notEqual(validateTermScheduleBounds(1, 31), null);
  assert.notEqual(validateTermScheduleBounds(1, 9999999999), null);
});
