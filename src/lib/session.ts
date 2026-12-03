import crypto from "node:crypto";
import bcrypt from "bcryptjs";

export const SESSION_COOKIE_NAME = "session_token";
export const LEGACY_COOKIE_NAME = "session_user_id";

// Minimum 32-byte secret for cryptographic HMAC-SHA256 operations
const DEV_FALLBACK_SECRET = "spm-default-development-secret-key-32-chars-long";

function getAuthSecret(): string {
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
 * Creates a cryptographically signed session token.
 * Token structure: `${userId}.${expiresAt}.${signature}`
 */
export function createSessionToken(
  userId: string,
  maxAgeMs = 7 * 24 * 60 * 60 * 1000 // 7 days
): string {
  const expiresAt = Date.now() + maxAgeMs;
  const payload = `${userId}:${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("hex");

  return `${userId}.${expiresAt}.${signature}`;
}

/**
 * Verifies a signed session token.
 * Validates timestamp expiration and HMAC signature using timing-safe comparison.
 * Returns the authenticated `userId` if valid, or `null` if expired or tampered with.
 */
export function verifySessionToken(token?: string | null): string | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [userId, expiresAtStr, signature] = parts;
  if (!userId || !expiresAtStr || !signature) {
    return null;
  }

  const expiresAt = parseInt(expiresAtStr, 10);
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return null; // Expired
  }

  const payload = `${userId}:${expiresAtStr}`;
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

    return userId;
  } catch {
    return null;
  }
}
