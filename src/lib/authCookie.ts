import { cookies, headers } from "next/headers";
import {
  LEGACY_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  computePasswordVersion,
  createSessionToken,
} from "@/lib/session";

const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;

export async function shouldUseSecureCookie(): Promise<boolean> {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  try {
    const headerList = await headers();
    const proto = headerList.get("x-forwarded-proto");
    if (proto) {
      return proto.split(",")[0].trim() === "https";
    }
    const host = (headerList.get("host") || "").toLowerCase();
    const isLocalHost =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");
    if (isLocalHost) {
      return false;
    }
  } catch {
    // Fallback when headers() is unavailable
  }
  return process.env.NODE_ENV === "production";
}

export async function issueSignedSessionCookie(
  userId: string,
  passwordHash: string
) {
  const pwv = computePasswordVersion(passwordHash);
  const token = createSessionToken(userId, pwv);
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: SEVEN_DAYS_SECONDS,
  });

  cookieStore.delete(LEGACY_COOKIE_NAME);
}

export async function clearSessionCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(LEGACY_COOKIE_NAME);
}
