import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normalizeJoinCode, validateJoinCodeFormat } from "@/lib/studentCode";

const UPPER_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER_CHARS = "abcdefghjkmnpqrstuvwxyz";
const DIGIT_CHARS = "23456789";
const MIXED_ALPHABET = UPPER_CHARS + LOWER_CHARS + DIGIT_CHARS;

/**
 * Generates an opaque 8-character mixed-case alphanumeric room code
 * (no dashes, spaces, or ambiguous characters like 0/O/o/1/I/l),
 * guaranteed to contain uppercase, lowercase, and digits.
 */
export function generateRandomJoinCode(): string {
  const chars: string[] = [
    UPPER_CHARS[crypto.randomInt(0, UPPER_CHARS.length)],
    LOWER_CHARS[crypto.randomInt(0, LOWER_CHARS.length)],
    DIGIT_CHARS[crypto.randomInt(0, DIGIT_CHARS.length)],
  ];
  for (let i = chars.length; i < 8; i++) {
    chars.push(MIXED_ALPHABET[crypto.randomInt(0, MIXED_ALPHABET.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/**
 * Finds a CourseTrack matching the entered join code with exact case-sensitive matching.
 * Rejects any input failing strict alphanumeric length/character validation before querying.
 */
export async function findTrackByExactJoinCode(rawJoinCode: string) {
  if (validateJoinCodeFormat(rawJoinCode) !== null) {
    return null;
  }
  const code = normalizeJoinCode(rawJoinCode);

  return prisma.courseTrack.findUnique({
    where: { joinCode: code },
    include: {
      term: {
        select: { id: true, academicYear: true, semester: true, isActive: true },
      },
    },
  });
}

/**
 * Checks whether any other CourseTrack already uses the exact same case-sensitive join code.
 */
export async function hasExactJoinCodeConflict(
  rawJoinCode: string,
  excludeTrackId?: string
): Promise<boolean> {
  const code = normalizeJoinCode(rawJoinCode);
  if (!code) return false;

  const existing = await prisma.courseTrack.findFirst({
    where: {
      joinCode: code,
      ...(excludeTrackId ? { id: { not: excludeTrackId } } : {}),
    },
    select: { id: true },
  });

  return Boolean(existing);
}
