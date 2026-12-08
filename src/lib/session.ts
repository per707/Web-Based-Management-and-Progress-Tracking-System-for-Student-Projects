import crypto from "node:crypto";
import bcrypt from "bcryptjs";

export const SESSION_COOKIE_NAME = "session_token";
export const LEGACY_COOKIE_NAME = "session_user_id";

// Minimum 32-byte secret for cryptographic HMAC-SHA256 operations
const DEV_FALLBACK_SECRET = "spm-default-development-secret-key-32-chars-long";

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production");
  }
  return DEV_FALLBACK_SECRET;
}

/**
 * Hashes a plaintext password using bcrypt with salt rounds of 10.
 */
export async function hashPassword(plaintext: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plaintext, salt);
}

/**
 * Verifies a password against a stored hash.
 * Supports transparent lazy-rehash: if the stored string is legacy plain-text,
 * verifies it and signals `needsRehash: true` so the caller can upgrade to bcrypt.
 */
export async function verifyPassword(
  attempt: string,
  storedHashOrPlain: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHashOrPlain || !attempt) {
    return { valid: false, needsRehash: false };
  }

  const isBcrypt =
    storedHashOrPlain.startsWith("$2a$") ||
    storedHashOrPlain.startsWith("$2b$") ||
    storedHashOrPlain.startsWith("$2y$");

  if (isBcrypt) {
    const valid = await bcrypt.compare(attempt, storedHashOrPlain);
    return { valid, needsRehash: false };
  }

  // Legacy plaintext match
  const valid = attempt === storedHashOrPlain;
  return { valid, needsRehash: valid };
}

/**
 * Computes a deterministic, non-reversible password version tag from a stored password hash.
 * Changing the password changes this version tag and immediately invalidates all prior session tokens.
 */
export function computePasswordVersion(passwordHash: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`pwv:${passwordHash}`)
    .digest("hex")
    .slice(0, 16);
}

/**
 * Constant-time comparison between two password version tags.
 */
export function isMatchingPasswordVersion(
  expectedVersion: string,
  candidateVersion: string
): boolean {
  if (!expectedVersion || !candidateVersion) {
    return false;
  }
  const bufA = Buffer.from(expectedVersion, "utf8");
  const bufB = Buffer.from(candidateVersion, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates a cryptographically signed session token bound to the current password version.
 * Token structure: `${userId}.${expiresAt}.${passwordVersion}.${signature}`
 */
export function createSessionToken(
  userId: string,
  passwordVersion: string,
  maxAgeMs = 7 * 24 * 60 * 60 * 1000 // 7 days
): string {
  const expiresAt = Date.now() + maxAgeMs;
  const payload = `${userId}:${expiresAt}:${passwordVersion}`;
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");

  return `${userId}.${expiresAt}.${passwordVersion}.${signature}`;
}

/**
 * Verifies a signed session token.
 * Validates timestamp expiration and HMAC signature using timing-safe comparison.
 * Returns `{ userId, passwordVersion }` if valid, or `null` if expired or tampered with.
 */
export function verifySessionToken(
  token?: string | null
): { userId: string; passwordVersion: string } | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 4) {
    return null;
  }

  const [userId, expiresAtStr, passwordVersion, signature] = parts;
  if (!userId || !expiresAtStr || !passwordVersion || !signature) {
    return null;
  }

  const expiresAt = parseInt(expiresAtStr, 10);
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return null; // Expired
  }

  const payload = `${userId}:${expiresAtStr}:${passwordVersion}`;
  const expectedSignature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");

  // Constant-time comparison to prevent timing attacks
  try {
    const sigBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (sigBuffer.length !== expectedBuffer.length) {
      return null;
    }

    if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
      return null;
    }

    return { userId, passwordVersion };
  } catch {
    return null;
  }
}
