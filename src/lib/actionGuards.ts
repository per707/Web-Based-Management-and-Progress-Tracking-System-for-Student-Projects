export const ALLOWED_TEACHER_ROLES = ["ADVISOR", "INSTRUCTOR"] as const;
export type AllowedTeacherRole = (typeof ALLOWED_TEACHER_ROLES)[number];

export const ALLOWED_PROGRAM_LEVELS = ["PVC", "PVS"] as const;
export type AllowedProgramLevel = (typeof ALLOWED_PROGRAM_LEVELS)[number];

export const ALLOWED_MAJOR_CODES = [
  "PVC_ALL",
  "PVS_PROG",
  "PVS_NET",
  "PVS_GAME",
  "PVS_TECH",
] as const;
export type AllowedMajorCode = (typeof ALLOWED_MAJOR_CODES)[number];

export const LOCKED_DEFENSE_MUTATION_STATUSES = [
  "IN_PROGRESS",
  "PASSED",
  "CONDITIONAL_PASSED",
] as const;

/**
 * Validates and normalizes teacher role input against the allowed teacher roles.
 * Defaults omitted/empty values to "ADVISOR", and rejects unknown values like "ADMIN".
 */
export function normalizeTeacherRole(raw?: string | null): AllowedTeacherRole | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return "ADVISOR";
  }
  if ((ALLOWED_TEACHER_ROLES as readonly string[]).includes(trimmed)) {
    return trimmed as AllowedTeacherRole;
  }
  return null;
}

/**
 * Validates student level and major code consistency.
 */
export function validateStudentMajorSelection(
  programLevel: string,
  majorCode: string
):
  | { ok: true; programLevel: AllowedProgramLevel; majorCode: AllowedMajorCode }
  | { ok: false; error: string } {
  const level = (programLevel || "").trim();
  const major = (majorCode || "").trim();

  if (level === "PVC") {
    return { ok: true, programLevel: "PVC", majorCode: "PVC_ALL" };
  }

  if (level === "PVS") {
    if (
      major === "PVS_PROG" ||
      major === "PVS_NET" ||
      major === "PVS_GAME" ||
      major === "PVS_TECH"
    ) {
      return { ok: true, programLevel: "PVS", majorCode: major };
    }
    return {
      ok: false,
      error: "กรุณาเลือกสาขางานระดับ ปวส. ให้ถูกต้อง",
    };
  }

  return {
    ok: false,
    error: "ระดับชั้นต้องเป็น ปวช. (PVC) หรือ ปวส. (PVS) เท่านั้น",
  };
}

/**
 * Enforces that TK2 submissions specify a positive integer week number (1..30)
 * while non-TK2 submissions use weekNumber 0.
 */
export function validateSubmissionWeekNumber(
  taskCode: string,
  weekNumberRaw: string | null
): { ok: true; weekNumber: number } | { ok: false; error: string } {
  const trimmed = (weekNumberRaw ?? "").trim();

  if (taskCode === "TK2") {
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: "กรุณาระบุเลขสัปดาห์ของแบบ ทค.2 ให้ถูกต้อง" };
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 30) {
      return { ok: false, error: "กรุณาระบุเลขสัปดาห์ของแบบ ทค.2 ให้ถูกต้อง" };
    }
    return { ok: true, weekNumber: parsed };
  }

  if (trimmed !== "" && trimmed !== "0") {
    return { ok: false, error: "งานประเภทนี้ไม่รองรับการระบุเลขสัปดาห์" };
  }

  return { ok: true, weekNumber: 0 };
}

/**
 * Returns false once topic defense has entered examination or passed.
 */
export function canMutateDefenseScheduleOrExpert(status?: string | null): boolean {
  if (!status) return true;
  return !(LOCKED_DEFENSE_MUTATION_STATUSES as readonly string[]).includes(status);
}

/**
 * Experts may respond only while invitation is PENDING and defense has not started/passed.
 */
export function canExpertRespondToInvitation(defense: {
  status?: string | null;
  expertStatus?: string | null;
}): boolean {
  return (
    defense.expertStatus === "PENDING" &&
    canMutateDefenseScheduleOrExpert(defense.status)
  );
}

/**
 * Students may submit conditional defense revisions only while status is CONDITIONAL_PASSED.
 */
export function canSubmitDefenseCondition(status?: string | null): boolean {
  return status === "CONDITIONAL_PASSED";
}

/**
 * Safely decodes URI-encoded filename segments, returning null on malformed sequences.
 */
export function safeDecodeFilename(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/**
 * HTML5 input pattern matching English project titles (safe under both RegExp /u and /v flags).
 */
export const ENGLISH_TITLE_HTML_PATTERN =
  "^(?=.*[A-Za-z])[A-Za-z0-9\\s.,:;'\"+\\(\\)\\-_\\/&@#%?!]+$";

/**
 * Parses a date or datetime string assuming Asia/Bangkok (+07:00) when no timezone offset is present.
 */
export function parseBangkokDateTimeInput(raw?: string | null): Date | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00+07:00`
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed}+07:00`
    : trimmed;

  const dt = new Date(normalized);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes HTML special characters to prevent HTML injection in email templates.
 */
export function escapeHtml(raw: string): string {
  return (raw || "").replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Validates that a submission/assignment review action is strictly "APPROVE" or "REQUEST_CHANGES".
 */
export function isValidReviewAction(
  action: unknown
): action is "APPROVE" | "REQUEST_CHANGES" {
  return action === "APPROVE" || action === "REQUEST_CHANGES";
}

/**
 * Allows file access for an invited defense expert only while invitation is PENDING or ACCEPTED
 * (blocks REJECTED or NONE experts from downloading group defense files).
 */
export function isAuthorizedExpertFileStatus(status?: string | null): boolean {
  return status === "PENDING" || status === "ACCEPTED";
}

export const MAX_PDF_PLACEMENTS = 50;
export const MAX_PLACEMENT_TEXT_LENGTH = 1000;

/**
 * Validates parsed JSON placements payload for PDF signing endpoints to prevent
 * null-element crashes and oversized-text CPU DoS.
 */
export function validatePlacementsPayload(
  raw: unknown
):
  | { ok: true; placements: Record<string, unknown>[] }
  | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return {
      ok: false,
      error: "กรุณาวางตำแหน่งลายเซ็นหรือข้อความอย่างน้อย 1 ตำแหน่ง",
    };
  }
  if (raw.length > MAX_PDF_PLACEMENTS) {
    return {
      ok: false,
      error: `ไม่สามารถวางตำแหน่งเกิน ${MAX_PDF_PLACEMENTS} รายการต่อครั้ง`,
    };
  }

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "ข้อมูลตำแหน่งการลงนามไม่ถูกต้อง" };
    }
    const rec = item as Record<string, unknown>;
    if (rec.text !== undefined && rec.text !== null) {
      if (typeof rec.text !== "string") {
        return { ok: false, error: "ข้อมูลข้อความประกอบการลงนามไม่ถูกต้อง" };
      }
      if (rec.text.length > MAX_PLACEMENT_TEXT_LENGTH) {
        return {
          ok: false,
          error: `ข้อความประกอบการลงนามต้องยาวไม่เกิน ${MAX_PLACEMENT_TEXT_LENGTH} ตัวอักษร`,
        };
      }
    }
  }

  return { ok: true, placements: raw as Record<string, unknown>[] };
}

/**
 * Validates academic semester (1..3) and optional TK2 weekNumber (1..30) bounds
 * before PostgreSQL queries to avoid INT4 overflow errors.
 */
export function validateTermScheduleBounds(
  semester: number,
  weekNumber?: number
): string | null {
  if (!Number.isInteger(semester) || semester < 1 || semester > 3) {
    return "ภาคเรียนต้องอยู่ระหว่าง 1 ถึง 3 เท่านั้น";
  }
  if (
    weekNumber !== undefined &&
    (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 30)
  ) {
    return "เลขสัปดาห์ต้องอยู่ระหว่าง 1 ถึง 30 เท่านั้น";
  }
  return null;
}
