"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { isDemoAuthEnabled } from "@/lib/auth";
import { clearSessionCookies, issueSignedSessionCookie } from "@/lib/authCookie";
import { verifyPassword, hashPassword } from "@/lib/session";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_PER_IDENTIFIER = 5;
const MAX_FAILED_PER_IP = 15;

export async function loginAction(formData: FormData) {
  const identifier = ((formData.get("username") as string) || "").trim();
  const password = (formData.get("password") as string) || "";

  if (!identifier || !password) {
    return { error: "กรุณากรอกชื่อผู้ใช้ (หรือรหัสนักศึกษา) และรหัสผ่าน" };
  }

  const reqHeaders = await headers();
  const ipAddress =
    reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip")?.trim() ||
    null;

  const normalizedId = identifier.toLowerCase();
  const windowStart = new Date(Date.now() - LOGIN_WINDOW_MS);

  const [idAttempts, ipAttempts] = await Promise.all([
    prisma.loginAttempt.count({
      where: { identifier: normalizedId, createdAt: { gte: windowStart } },
    }),
    ipAddress
      ? prisma.loginAttempt.count({
          where: {
            ipAddress,
            identifier: { not: { startsWith: "reg_code:" } },
            createdAt: { gte: windowStart },
          },
        })
      : Promise.resolve(0),
  ]);

  if (idAttempts >= MAX_FAILED_PER_IDENTIFIER || ipAttempts >= MAX_FAILED_PER_IP) {
    return {
      error: "มีการพยายามเข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง",
    };
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { studentCode: identifier }],
    },
  });

  if (!user) {
    try {
      await prisma.loginAttempt.create({
        data: { identifier: normalizedId, ipAddress },
      });
    } catch (err) {
      console.error("Failed to record login attempt:", err);
    }
    return {
      error: "ชื่อผู้ใช้ รหัสนักศึกษา หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
    };
  }

  const userKey = `user:${user.id}`;
  const userAttempts = await prisma.loginAttempt.count({
    where: { identifier: userKey, createdAt: { gte: windowStart } },
  });
  if (userAttempts >= MAX_FAILED_PER_IDENTIFIER) {
    return {
      error: "มีการพยายามเข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง",
    };
  }

  // Verify password with support for lazy migration from plaintext to bcrypt
  const { valid, needsRehash } = await verifyPassword(password, user.password);

  if (!valid) {
    try {
      await prisma.loginAttempt.create({
        data: { identifier: userKey, ipAddress },
      });
    } catch (err) {
      console.error("Failed to record login attempt:", err);
    }
    return {
      error: "ชื่อผู้ใช้ รหัสนักศึกษา หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
    };
  }

  try {
    await prisma.loginAttempt.deleteMany({
      where: {
        OR: [
          { identifier: normalizedId },
          { identifier: userKey },
          { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
        ],
      },
    });
  } catch (err) {
    console.error("Failed to clear login attempts:", err);
  }

  let activePasswordHash = user.password;

  // Transparent Lazy Migration: auto-upgrade plaintext to bcrypt in DB
  if (needsRehash) {
    try {
      const hashedPassword = await hashPassword(password);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: hashedPassword },
      });
      activePasswordHash = hashedPassword;
    } catch (e) {
      console.error("Failed to upgrade legacy password hash:", e);
    }
  }

  await issueSignedSessionCookie(user.id, activePasswordHash);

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
    select: { id: true, password: true },
  });

  if (!user) {
    try {
      revalidateTag("demo-users");
      revalidatePath("/login");
    } catch (err) {
      console.warn("Failed to revalidate demo-users after missing demo user:", err);
    }
    return {
      error: "ข้อมูลบัญชีจำลองมีการอัปเดตใหม่ กรุณารีเฟรชหน้าเว็บแล้วคลิกอีกครั้ง",
    };
  }

  await issueSignedSessionCookie(user.id, user.password);

  redirect("/dashboard");
}

export async function logoutAction() {
  await clearSessionCookies();
  redirect("/login");
}
