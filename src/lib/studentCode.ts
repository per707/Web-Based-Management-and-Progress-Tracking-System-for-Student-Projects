export const INSTITUTIONAL_EMAIL_DOMAIN = "utc.ac.th";

export interface CurriculumPreset {
  level: "PVC" | "PVS";
  majorCode: string;
  label: string;
}

export const DEFAULT_CURRICULUM_MAP: Record<string, CurriculumPreset> = {
  "21909": {
    level: "PVC",
    majorCode: "PVC_ALL",
    label: "เทคโนโลยีคอมพิวเตอร์ (ปวช.)",
  },
  "31901": {
    level: "PVS",
    majorCode: "PVS_TECH",
    label: "เทคโนโลยีสารสนเทศ",
  },
  "31903": {
    level: "PVS",
    majorCode: "PVS_PROG",
    label: "คอมพิวเตอร์โปรแกรมเมอร์",
  },
  "31905": {
    level: "PVS",
    majorCode: "PVS_GAME",
    label: "คอมพิวเตอร์เกมและแอนิเมชัน",
  },
  "31908": {
    level: "PVS",
    majorCode: "PVS_NET",
    label: "เครือข่ายคอมพิวเตอร์และความปลอดภัย",
  },
};

export interface ParsedStudentCode {
  studentCode: string;
  entryYear: string;
  levelDigit: "2" | "3";
  programLevel: "PVC" | "PVS";
  curriculumCode: string;
  majorDigits: string;
  classroom: string;
  studentNumber: string;
  institutionalEmail: string;
  defaultMajorCode: string | null;
  defaultMajorLabel: string | null;
}

export type ParseStudentCodeResult =
  | { ok: true; data: ParsedStudentCode }
  | { ok: false; error: string };

/**
 * Decodes an 11-digit vocational student ID:
 * - digits 0..1: entryYear (e.g. "68")
 * - digit 2: level ("2" = ปวช., "3" = ปวส.; "4" = ป.ตรี is rejected)
 * - digits 2..6: 5-digit MOE curriculum code (e.g. "21909", "31903")
 * - digits 3..6: 4-digit major digits (e.g. "1903")
 * - digit 7: classroom (e.g. "3")
 * - digits 8..10: sequence number (e.g. "005")
 */
export function parseStudentCode(raw: string): ParseStudentCodeResult {
  const cleaned = (raw || "").trim();
  if (!/^\d{11}$/.test(cleaned)) {
    return {
      ok: false,
      error: "รหัสนักศึกษาต้องเป็นตัวเลขเท่านั้น และมีความยาวครบ 11 หลัก (เช่น 68319033005)",
    };
  }

  const entryYear = cleaned.slice(0, 2);
  const levelDigit = cleaned.slice(2, 3);
  const curriculumCode = cleaned.slice(2, 7);
  const majorDigits = cleaned.slice(3, 7);
  const classroom = cleaned.slice(7, 8);
  const studentNumber = cleaned.slice(8, 11);

  if (levelDigit === "4") {
    return {
      ok: false,
      error: "ระบบนี้รองรับเฉพาะนักศึกษาระดับ ปวช. และ ปวส. เท่านั้น (ไม่รองรับระดับปริญญาตรี)",
    };
  }

  if (levelDigit !== "2" && levelDigit !== "3") {
    return {
      ok: false,
      error: "หลักที่ 3 ของรหัสนักศึกษาต้องเป็น 2 (ปวช.) หรือ 3 (ปวส.) เท่านั้น",
    };
  }

  const programLevel: "PVC" | "PVS" = levelDigit === "2" ? "PVC" : "PVS";
  const preset = DEFAULT_CURRICULUM_MAP[curriculumCode] || null;

  return {
    ok: true,
    data: {
      studentCode: cleaned,
      entryYear,
      levelDigit,
      programLevel,
      curriculumCode,
      majorDigits,
      classroom,
      studentNumber,
      institutionalEmail: `${cleaned}@${INSTITUTIONAL_EMAIL_DOMAIN}`,
      defaultMajorCode: preset?.majorCode || null,
      defaultMajorLabel: preset?.label || null,
    },
  };
}

/**
 * Parses comma-separated 5-digit MOE curriculum codes from CourseTrack.curriculumCode.
 */
export function parseCurriculumCodeList(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\s;]+/)
    .map((part) => part.trim())
    .filter((part) => /^\d{5}$/.test(part));
}

export function validateCurriculumCodeInput(raw: string): {
  ok: true;
  normalized: string;
  codes: string[];
} | { ok: false; error: string } {
  const parts = (raw || "")
    .split(/[,\s;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return {
      ok: false,
      error: "กรุณาระบุรหัสสาขาหลักสูตรอย่างน้อย 1 รหัส (ตัวเลข 5 หลัก เช่น 31903)",
    };
  }

  for (const part of parts) {
    if (!/^\d{5}$/.test(part)) {
      return {
        ok: false,
        error: `รหัสสาขาหลักสูตร "${part}" ไม่ถูกต้อง (ต้องเป็นตัวเลข 5 หลัก เช่น 21909 หรือ 31903 หากมีหลายรหัสให้คั่นด้วยเครื่องหมายจุลภาค)`,
      };
    }
  }

  const unique = Array.from(new Set(parts));
  return {
    ok: true,
    normalized: unique.join(","),
    codes: unique,
  };
}

export function doesStudentMatchTrack(
  parsed: ParsedStudentCode,
  track: { level: string; code: string; curriculumCode?: string | null }
): boolean {
  if (parsed.programLevel !== track.level) {
    return false;
  }

  const configuredCodes = parseCurriculumCodeList(track.curriculumCode);
  if (configuredCodes.length > 0) {
    return configuredCodes.includes(parsed.curriculumCode);
  }

  return parsed.defaultMajorCode === track.code;
}

export const JOIN_CODE_MIN_LENGTH = 6;
export const JOIN_CODE_MAX_LENGTH = 16;

export function normalizeJoinCode(raw: string): string {
  return (raw || "").trim();
}

export function validateJoinCodeFormat(raw: string): string | null {
  const trimmed = normalizeJoinCode(raw);
  if (!trimmed) {
    return "กรุณากรอกรหัสเข้าห้องเรียนที่ได้รับจากอาจารย์ประจำวิชา";
  }
  if (/[\s\-\u2010-\u2015\u2212]|[^A-Za-z0-9]/.test(trimmed)) {
    return "รหัสเข้าห้องเรียนต้องใช้เฉพาะตัวอักษรภาษาอังกฤษ (A–Z, a–z) และตัวเลข (0–9) เท่านั้น ห้ามมีช่องว่าง ขีด หรืออักขระพิเศษ";
  }
  if (trimmed.length < JOIN_CODE_MIN_LENGTH) {
    return `รหัสเข้าห้องเรียนไม่ครบ (ต้องมีความยาวอย่างน้อย ${JOIN_CODE_MIN_LENGTH} ตัวอักษร ขณะนี้กรอก ${trimmed.length} ตัวอักษร)`;
  }
  if (trimmed.length > JOIN_CODE_MAX_LENGTH) {
    return `รหัสเข้าห้องเรียนยาวเกินกำหนด (สูงสุด ${JOIN_CODE_MAX_LENGTH} ตัวอักษร)`;
  }
  return null;
}
