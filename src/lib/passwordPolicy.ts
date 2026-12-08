export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "qwertyui",
  "abc12345",
  "abcd1234",
  "admin123",
  "student123",
  "utc12345",
  "11111111",
  "00000000",
  "pass1234",
]);

export type PasswordStrengthLevel = 0 | 1 | 2 | 3 | 4;

export interface PasswordEvaluation {
  hasValidLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
  hasNoWhitespace: boolean;
  notStudentCode: boolean;
  notCommonWeak: boolean;
  hasUpperAndLower: boolean;
  hasSpecial: boolean;
  isLongBonus: boolean;
  isValid: boolean;
  strengthLevel: PasswordStrengthLevel;
  strengthLabel: string;
}

export function evaluatePassword(
  password: string,
  studentCode?: string | null
): PasswordEvaluation {
  const pw = password || "";
  const normalizedCode = (studentCode || "").trim().toLowerCase();

  const hasValidLength =
    pw.length >= MIN_PASSWORD_LENGTH && pw.length <= MAX_PASSWORD_LENGTH;
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasNumber = /\d/.test(pw);
  const hasNoWhitespace = !/\s/.test(pw);
  const notStudentCode =
    !normalizedCode || pw.trim().toLowerCase() !== normalizedCode;
  const notCommonWeak = !COMMON_WEAK_PASSWORDS.has(pw.toLowerCase());

  const hasUpperAndLower = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(pw);
  const isLongBonus = pw.length >= 12;

  const isValid =
    hasValidLength &&
    hasLetter &&
    hasNumber &&
    hasNoWhitespace &&
    notStudentCode &&
    notCommonWeak;

  let strengthLevel: PasswordStrengthLevel = 0;
  let strengthLabel = "";

  if (pw.length > 0) {
    if (!isValid) {
      strengthLevel = 1;
      strengthLabel = "อ่อน";
    } else {
      const bonusCount =
        (hasUpperAndLower ? 1 : 0) +
        (hasSpecial ? 1 : 0) +
        (isLongBonus ? 1 : 0);
      if (bonusCount === 0) {
        strengthLevel = 2;
        strengthLabel = "พอใช้";
      } else if (bonusCount === 1) {
        strengthLevel = 3;
        strengthLabel = "ดี";
      } else {
        strengthLevel = 4;
        strengthLabel = "แข็งแรงมาก";
      }
    }
  }

  return {
    hasValidLength,
    hasLetter,
    hasNumber,
    hasNoWhitespace,
    notStudentCode,
    notCommonWeak,
    hasUpperAndLower,
    hasSpecial,
    isLongBonus,
    isValid,
    strengthLevel,
    strengthLabel,
  };
}

export function validatePasswordPolicy(
  password: string,
  confirmPassword: string,
  studentCode?: string | null
): string | null {
  const pw = password || "";
  const evalRes = evaluatePassword(pw, studentCode);

  if (pw.length < MIN_PASSWORD_LENGTH) {
    return `รหัสผ่านต้องมีความยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`;
  }
  if (pw.length > MAX_PASSWORD_LENGTH) {
    return `รหัสผ่านยาวเกินกำหนด (สูงสุด ${MAX_PASSWORD_LENGTH} ตัวอักษร)`;
  }
  if (!evalRes.hasNoWhitespace) {
    return "รหัสผ่านห้ามมีช่องว่างหรือเว้นวรรค";
  }
  if (!evalRes.hasLetter || !evalRes.hasNumber) {
    return "รหัสผ่านต้องมีทั้งตัวอักษรภาษาอังกฤษ และตัวเลขอย่างน้อยอย่างละ 1 ตัว";
  }
  if (!evalRes.notStudentCode) {
    return "ห้ามตั้งรหัสผ่านให้เหมือนรหัสนักศึกษา";
  }
  if (!evalRes.notCommonWeak) {
    return "รหัสผ่านนี้คาดเดาง่ายเกินไป กรุณาตั้งรหัสผ่านที่ปลอดภัยกว่านี้";
  }
  if (pw !== confirmPassword) {
    return "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
  }
  return null;
}
