"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isDemoAuthEnabled } from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  LEGACY_COOKIE_NAME,
  createSessionToken,
  verifyPassword,
  hashPassword,
} from "@/lib/session";

const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;

async function shouldUseSecureCookie(): Promise<boolean> {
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

export async function loginAction(formData: FormData) {
  const identifier = ((formData.get("username") as string) || "").trim();
  const password = (formData.get("password") as string) || "";

  if (!identifier || !password) {
    return { error: "กรุณากรอกชื่อผู้ใช้ (หรือรหัสนักศึกษา) และรหัสผ่าน" };
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { studentCode: identifier }],
    },
  });

  if (!user) {
    return {
      error: `ไม่พบบัญชีผู้ใช้ "${identifier}" (กรุณาตรวจสอบ Username เช่น inst_prog, pvs_prog01 หรือรหัสนักศึกษา)`,
    };
  }

  // Verify password with support for lazy migration from plaintext to bcrypt
  const { valid, needsRehash } = await verifyPassword(password, user.password);

  if (!valid) {
    return { error: "รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง" };
  }

  // Transparent Lazy Migration: auto-upgrade plaintext to bcrypt in DB
  if (needsRehash) {
    try {
      const hashedPassword = await hashPassword(password);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: hashedPassword },
      });
    } catch (e) {
      console.error("Failed to upgrade legacy password hash:", e);
    }
  }

  // Issue cryptographically signed session token
  const token = createSessionToken(user.id);
  const cookieStore = await cookies();
  const secure = await shouldUseSecureCookie();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: SEVEN_DAYS_SECONDS,
  });

  // Clean up legacy plaintext cookie
  cookieStore.delete(LEGACY_COOKIE_NAME);

  redirect("/dashboard");
}

export async function switchDemoUserAction(idOrUsername: string) {
  if (!isDemoAuthEnabled()) {
    return { error: "ระบบสลับบัญชีจำลอง (1-Click Demo Login) ถูกปิดใช้งานแล้ว" };
  }

  const target = (idOrUsername || "").trim();
  if (!target) {
    return { error: "ไม่พบข้อมูลบัญชีที่เลือก" };
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: target }, { id: target }],
    },
    select: { id: true },
  });

  if (!user) {
    try {
      revalidateTag("demo-users");
      revalidatePath("/login");
    } catch {}
    return {
      error: "ข้อมูลบัญชีจำลองมีการอัปเดตใหม่ กรุณารีเฟรชหน้าเว็บแล้วคลิกอีกครั้ง",
    };
  }

  // Issue legitimate signed token for 1-click testing
  const token = createSessionToken(user.id);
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

  redirect("/dashboard");
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(LEGACY_COOKIE_NAME);
  redirect("/login");
}
