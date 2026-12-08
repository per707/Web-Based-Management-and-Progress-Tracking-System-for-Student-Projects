export const PROFILE_TITLE_PREFIXES = ["นาย", "นางสาว", "นาง"] as const;

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 100;
export const MAX_FIRST_NAME_LENGTH = 45;
export const MAX_LAST_NAME_LENGTH = 45;
export const MAX_PHONE_LENGTH = 20;
export const MAX_LINE_ID_LENGTH = 50;
export const MAX_EXPERTISE_LENGTH = 300;
export const MAX_BIO_LENGTH = 2000;

export function splitThaiNamePrefix(fullName: string): {
  prefix: string;
  body: string;
} {
  const trimmed = (fullName || "").trim();
  const orderedPrefixes = [...PROFILE_TITLE_PREFIXES].sort(
    (a, b) => b.length - a.length
  );
  for (const prefix of orderedPrefixes) {
    if (trimmed.startsWith(prefix)) {
      return {
        prefix,
        body: trimmed.slice(prefix.length).trim(),
      };
    }
  }
  return {
    prefix: "นาย",
    body: trimmed,
  };
}

export function stripDuplicateThaiPrefix(firstName: string): string {
  const trimmed = (firstName || "").replace(/\s+/g, " ").trim();
  const orderedPrefixes = [...PROFILE_TITLE_PREFIXES].sort(
    (a, b) => b.length - a.length
  );
  for (const prefix of orderedPrefixes) {
    if (trimmed.startsWith(prefix)) {
      const remainder = trimmed.slice(prefix.length).trim();
      if (remainder.length > 0) {
        return remainder;
      }
    }
  }
  return trimmed;
}

export function splitThaiFullName(fullName: string): {
  prefix: string;
  firstName: string;
  lastName: string;
} {
  const { prefix, body } = splitThaiNamePrefix(fullName);
  const normalizedBody = body.replace(/\s+/g, " ").trim();
  if (!normalizedBody) {
    return { prefix, firstName: "", lastName: "" };
  }
  const match = normalizedBody.match(/^([^\s]+)(?:\s+([\s\S]+))?$/);
  if (!match) {
    return { prefix, firstName: normalizedBody, lastName: "" };
  }
  return {
    prefix,
    firstName: match[1] || "",
    lastName: (match[2] || "").trim(),
  };
}

export function validateDisplayName(
  raw: string
): { ok: true; normalized: string } | { ok: false; error: string } {
  const collapsed = (raw || "").replace(/\s+/g, " ").trim();
  if (/[\u0000-\u001F\u007F]/.test(raw || "")) {
    return { ok: false, error: "ชื่อ-นามสกุลมีอักขระที่ไม่อนุญาต" };
  }
  if (collapsed.length < MIN_NAME_LENGTH) {
    return {
      ok: false,
      error: `ชื่อ-นามสกุลต้องมีความยาวอย่างน้อย ${MIN_NAME_LENGTH} ตัวอักษร`,
    };
  }
  if (collapsed.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `ชื่อ-นามสกุลต้องไม่เกิน ${MAX_NAME_LENGTH} ตัวอักษร`,
    };
  }
  return { ok: true, normalized: collapsed };
}

export function composeAndValidateThaiName(params: {
  prefix: string;
  firstName: string;
  lastName: string;
}):
  | { ok: true; normalized: string; firstName: string; lastName: string }
  | { ok: false; error: string; field: "firstName" | "lastName" } {
  const allowedPrefix = (
    PROFILE_TITLE_PREFIXES as readonly string[]
  ).includes(params.prefix)
    ? params.prefix
    : "นาย";

  if (/[\u0000-\u001F\u007F]/.test(params.firstName || "")) {
    return {
      ok: false,
      error: "ชื่อจริงมีอักขระที่ไม่อนุญาต",
      field: "firstName",
    };
  }
  if (/[\u0000-\u001F\u007F]/.test(params.lastName || "")) {
    return {
      ok: false,
      error: "นามสกุลมีอักขระที่ไม่อนุญาต",
      field: "lastName",
    };
  }

  const cleanFirst = stripDuplicateThaiPrefix(params.firstName).replace(
    /\s+/g,
    ""
  );
  const cleanLast = (params.lastName || "").replace(/\s+/g, " ").trim();

  if (cleanFirst.length < 2) {
    return {
      ok: false,
      error: "กรุณากรอกชื่อจริงอย่างน้อย 2 ตัวอักษร",
      field: "firstName",
    };
  }
  if (cleanFirst.length > MAX_FIRST_NAME_LENGTH) {
    return {
      ok: false,
      error: `ชื่อจริงต้องไม่เกิน ${MAX_FIRST_NAME_LENGTH} ตัวอักษร`,
      field: "firstName",
    };
  }

  if (cleanLast.length < 2) {
    return {
      ok: false,
      error: "กรุณากรอกนามสกุลอย่างน้อย 2 ตัวอักษร",
      field: "lastName",
    };
  }
  if (cleanLast.length > MAX_LAST_NAME_LENGTH) {
    return {
      ok: false,
      error: `นามสกุลต้องไม่เกิน ${MAX_LAST_NAME_LENGTH} ตัวอักษร`,
      field: "lastName",
    };
  }

  const composed = `${allowedPrefix}${cleanFirst} ${cleanLast}`;
  const fullRes = validateDisplayName(composed);
  if (!fullRes.ok) {
    return { ok: false, error: fullRes.error, field: "firstName" };
  }

  return {
    ok: true,
    normalized: fullRes.normalized,
    firstName: cleanFirst,
    lastName: cleanLast,
  };
}

export function validatePhone(
  raw: string | null | undefined
): { ok: true; normalized: string | null } | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, normalized: null };
  }
  if (trimmed.length > MAX_PHONE_LENGTH) {
    return {
      ok: false,
      error: `เบอร์โทรศัพท์ต้องไม่เกิน ${MAX_PHONE_LENGTH} ตัวอักษร`,
    };
  }
  const digits = trimmed.replace(/[\s-]/g, "");
  if (!/^0\d{8,9}$/.test(digits)) {
    return {
      ok: false,
      error: "เบอร์โทรศัพท์ต้องเป็นตัวเลข 9–10 หลักขึ้นต้นด้วย 0 (เช่น 081-234-5678)",
    };
  }
  return { ok: true, normalized: digits };
}

export function validateLineId(
  raw: string | null | undefined
): { ok: true; normalized: string | null } | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, normalized: null };
  }
  if (trimmed.length < 2) {
    return {
      ok: false,
      error: "LINE ID ต้องมีความยาวอย่างน้อย 2 ตัวอักษร",
    };
  }
  if (trimmed.length > MAX_LINE_ID_LENGTH) {
    return {
      ok: false,
      error: `LINE ID ต้องไม่เกิน ${MAX_LINE_ID_LENGTH} ตัวอักษร`,
    };
  }
  if (!/^[a-zA-Z0-9._@-]+$/.test(trimmed)) {
    return {
      ok: false,
      error: "LINE ID ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ . _ - @",
    };
  }
  return { ok: true, normalized: trimmed };
}
