export const MAX_COMMENT_LENGTH = 1000;
export const MAX_TITLE_LENGTH = 150;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_SLOT_LABEL_LENGTH = 80;

export function validateTextLength(
  value: string | null | undefined,
  max: number,
  label: string
): string | null {
  const len = (value || "").trim().length;
  if (len > max) {
    return `${label}ยาวเกินกำหนด (สูงสุด ${max.toLocaleString("th-TH")} ตัวอักษร)`;
  }
  return null;
}
