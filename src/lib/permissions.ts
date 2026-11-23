export const PROGRAM_LEVEL_LABELS: Record<string, string> = {
  PVC: "ปวช.",
  PVS: "ปวส.",
};

export const MAJOR_LABELS: Record<string, string> = {
  PVC_ALL: "เทคโนโลยีคอมพิวเตอร์ (ปวช.)",
  PVS_PROG: "โปรแกรมเมอร์",
  PVS_NET: "เครือข่าย",
  PVS_GAME: "เกมและแอนิเมชัน",
  PVS_TECH: "เทคโนโลยีคอมพิวเตอร์",
};

export const SCHEDULING_MODE_LABELS: Record<string, string> = {
  INSTRUCTOR_FIRST: "อาจารย์ประจำวิชานัดสอบรอบปกติ (ไม่ทัน/ไม่ผ่าน ให้นักศึกษานัดใหม่)",
  STUDENT_BOOKING: "ให้นักศึกษาประสานเชิญผู้เชี่ยวชาญและขอนัดสอบเอง",
};

export function getProgramLevelLabel(level?: string | null): string {
  if (!level) return "";
  return PROGRAM_LEVEL_LABELS[level] || level;
}

export function getMajorLabel(majorCode?: string | null): string {
  if (!majorCode) return "";
  return MAJOR_LABELS[majorCode] || majorCode;
}

export function isSuperAdmin(
  user?: { role?: string; isAdmin?: boolean } | null
): boolean {
  return Boolean(user && (user.role === "ADMIN" || user.isAdmin));
}

export function isDepartmentHeadUser(
  user?: { isDepartmentHead?: boolean } | null
): boolean {
  return Boolean(user?.isDepartmentHead);
}

export function hasInstructedTracks(
  user?: { role?: string; instructedTracks?: Array<{ id: string }> } | null
): boolean {
  if (!user) return false;
  return user.role === "INSTRUCTOR" || (user.instructedTracks?.length ?? 0) > 0;
}

export function isGroupInstructor(
  user?: { id: string; role?: string } | null,
  group?: { track?: { instructorId?: string | null } | null; trackId?: string | null } | null
): boolean {
  if (!user || !group) return false;
  if (group.track?.instructorId) {
    return group.track.instructorId === user.id;
  }
  return false;
}
