"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { clearSessionCookies, issueSignedSessionCookie } from "@/lib/authCookie";
import { getAuthSecret, hashPassword } from "@/lib/session";
import { getProgramLevelLabel } from "@/lib/permissions";
import { OtpPurpose, sendOtpEmail } from "@/lib/emailService";
import {
  doesStudentMatchTrack,
  normalizeJoinCode,
  parseStudentCode,
  validateJoinCodeFormat,
} from "@/lib/studentCode";
import { findTrackByExactJoinCode } from "@/lib/studentCodeServer";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";
import { validateDisplayName } from "@/lib/profileValidation";

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_OTP_PER_EMAIL_HOUR = 5;
const MAX_OTP_PER_IP_HOUR = 15;
const MAX_OTP_ATTEMPTS = 5;

const REG_VERIFY_WINDOW_MS = 15 * 60 * 1000;
const MAX_REG_VERIFY_FAILS_PER_CODE = 10;
const MAX_REG_VERIFY_FAILS_PER_IP = 10;
const REG_CODE_ATTEMPT_PREFIX = "reg_code:";

function hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${purpose}:${otp}`)
    .digest("hex");
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function getClientIp(): Promise<string | null> {
  try {
    const h = await headers();
    const xff = h.get("x-forwarded-for");
    if (xff) {
      return xff.split(",")[0].trim().slice(0, 64) || null;
    }
    const realIp = h.get("x-real-ip");
    return realIp ? realIp.trim().slice(0, 64) : null;
  } catch {
    return null;
  }
}

async function checkOtpRateLimit(params: {
  email: string;
  purpose: OtpPurpose;
  requestIp: string | null;
}): Promise<string | null> {
  const now = Date.now();
  const oneHourAgo = new Date(now - ONE_HOUR_MS);

  const [latestForEmail, emailHourlyCount, ipHourlyCount] = await Promise.all([
    prisma.emailOtpVerification.findFirst({
      where: {
        email: params.email,
        purpose: params.purpose,
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    prisma.emailOtpVerification.count({
      where: {
        email: params.email,
        purpose: params.purpose,
        createdAt: { gte: oneHourAgo },
      },
    }),
    params.requestIp
      ? prisma.emailOtpVerification.count({
          where: {
            requestIp: params.requestIp,
            createdAt: { gte: oneHourAgo },
          },
        })
      : Promise.resolve(0),
  ]);

  if (latestForEmail) {
    const elapsedMs = now - latestForEmail.createdAt.getTime();
    if (elapsedMs < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - elapsedMs) / 1000);
      return `กรุณารออีก ${waitSec} วินาที ก่อนขอรหัส OTP ใหม่อีกครั้ง`;
    }
  }

  if (emailHourlyCount >= MAX_OTP_PER_EMAIL_HOUR) {
    return "ขอรหัส OTP เกินจำนวนครั้งที่กำหนดใน 1 ชั่วโมง กรุณารอสักครู่แล้วลองใหม่อีกครั้ง";
  }

  if (params.requestIp && ipHourlyCount >= MAX_OTP_PER_IP_HOUR) {
    return "มีการขอรหัส OTP จากเครือข่ายนี้เกินจำนวนที่กำหนด กรุณาลองใหม่ในภายหลัง";
  }

  return null;
}

async function isRegistrationVerifyRateLimited(
  studentCode: string,
  ipAddress: string | null
): Promise<boolean> {
  const windowStart = new Date(Date.now() - REG_VERIFY_WINDOW_MS);
  const codeIdentifier = `${REG_CODE_ATTEMPT_PREFIX}${studentCode}`;

  const [codeAttempts, ipAttempts] = await Promise.all([
    prisma.loginAttempt.count({
      where: { identifier: codeIdentifier, createdAt: { gte: windowStart } },
    }),
    ipAddress
      ? prisma.loginAttempt.count({
          where: {
            identifier: { startsWith: REG_CODE_ATTEMPT_PREFIX },
            ipAddress,
            createdAt: { gte: windowStart },
          },
        })
      : Promise.resolve(0),
  ]);

  return (
    codeAttempts >= MAX_REG_VERIFY_FAILS_PER_CODE ||
    ipAttempts >= MAX_REG_VERIFY_FAILS_PER_IP
  );
}

async function recordRegistrationVerifyFailure(
  studentCode: string,
  ipAddress: string | null
) {
  try {
    await prisma.loginAttempt.create({
      data: {
        identifier: `${REG_CODE_ATTEMPT_PREFIX}${studentCode}`,
        ipAddress,
      },
    });
  } catch (err) {
    console.error("Failed to record registration verification attempt:", err);
  }
}

async function clearRegistrationVerifyFailures(studentCode: string) {
  try {
    await prisma.loginAttempt.deleteMany({
      where: {
        OR: [
          { identifier: `${REG_CODE_ATTEMPT_PREFIX}${studentCode}` },
          {
            identifier: { startsWith: REG_CODE_ATTEMPT_PREFIX },
            createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        ],
      },
    });
  } catch (err) {
    console.error("Failed to clear registration verification attempts:", err);
  }
}

export async function requestRegistrationOtpAction(formData: FormData): Promise<{
  success?: boolean;
  email?: string;
  joinCode?: string;
  trackLabel?: string;
  cooldownSeconds?: number;
  devHint?: boolean;
  error?: string;
  field?: "studentCode" | "joinCode";
}> {
  const studentCodeRaw = (formData.get("studentCode") as string) || "";
  const joinCodeRaw = (formData.get("joinCode") as string) || "";

  const parsed = parseStudentCode(studentCodeRaw);
  if (!parsed.ok) {
    return { error: parsed.error, field: "studentCode" };
  }

  const joinCodeErr = validateJoinCodeFormat(joinCodeRaw);
  if (joinCodeErr) {
    return {
      error: joinCodeErr,
      field: "joinCode",
    };
  }
  const joinCode = normalizeJoinCode(joinCodeRaw);

  const requestIp = await getClientIp();
  if (await isRegistrationVerifyRateLimited(parsed.data.studentCode, requestIp)) {
    return {
      error:
        "มีการตรวจสอบข้อมูลไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง",
    };
  }

  const [existingUser, track] = await Promise.all([
    prisma.user.findFirst({
      where: {
        OR: [
          { studentCode: parsed.data.studentCode },
          { username: parsed.data.studentCode },
          { email: { equals: parsed.data.institutionalEmail, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    }),
    findTrackByExactJoinCode(joinCodeRaw),
  ]);

  if (
    existingUser ||
    !track ||
    !track.term.isActive ||
    !track.isRegistrationOpen ||
    !doesStudentMatchTrack(parsed.data, track)
  ) {
    await recordRegistrationVerifyFailure(parsed.data.studentCode, requestIp);
    return {
      error:
        "ไม่สามารถยืนยันสิทธิ์ลงทะเบียนได้ กรุณาตรวจสอบรหัสนักศึกษาและรหัสเข้าห้องเรียน (รวมถึงตัวพิมพ์ใหญ่–เล็ก) ให้ถูกต้อง หรือติดต่ออาจารย์ประจำวิชา",
    };
  }

  const rateLimitErr = await checkOtpRateLimit({
    email: parsed.data.institutionalEmail,
    purpose: "REGISTER",
    requestIp,
  });
  if (rateLimitErr) {
    return { error: rateLimitErr };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(parsed.data.institutionalEmail, "REGISTER", otp);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const createdOtp = await prisma.$transaction(async (tx) => {
    await tx.emailOtpVerification.updateMany({
      where: {
        email: parsed.data.institutionalEmail,
        purpose: "REGISTER",
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    return tx.emailOtpVerification.create({
      data: {
        email: parsed.data.institutionalEmail,
        studentCode: parsed.data.studentCode,
        purpose: "REGISTER",
        trackId: track.id,
        otpHash,
        requestIp,
        expiresAt,
      },
      select: { id: true },
    });
  });

  const mailRes = await sendOtpEmail({
    to: parsed.data.institutionalEmail,
    otp,
    purpose: "REGISTER",
  });

  if (!mailRes.delivered) {
    try {
      await prisma.emailOtpVerification.delete({
        where: { id: createdOtp.id },
      });
    } catch (err) {
      console.warn("Failed to rollback undelivered registration OTP:", err);
    }
    return { error: mailRes.error || "ไม่สามารถส่งรหัส OTP ทางอีเมลได้ในขณะนี้" };
  }

  await clearRegistrationVerifyFailures(parsed.data.studentCode);

  return {
    success: true,
    email: parsed.data.institutionalEmail,
    joinCode: track.joinCode || joinCode,
    trackLabel: `${getProgramLevelLabel(track.level)} • ${track.majorName} ภาคเรียน ${track.term.semester}/${track.term.academicYear}`,
    cooldownSeconds: 60,
    devHint: mailRes.driver === "console",
  };
}

export async function verifyRegistrationOtpAction(formData: FormData): Promise<{
  error?: string;
  field?: "otp" | "fullName" | "password" | "studentCode" | "joinCode";
}> {
  const studentCodeRaw = (formData.get("studentCode") as string) || "";
  const joinCodeRaw = (formData.get("joinCode") as string) || "";
  const fullNameRaw = (formData.get("fullName") as string) || "";
  const password = (formData.get("password") as string) || "";
  const confirmPassword = (formData.get("confirmPassword") as string) || "";
  const otp = ((formData.get("otp") as string) || "").trim();

  const parsed = parseStudentCode(studentCodeRaw);
  if (!parsed.ok) return { error: parsed.error, field: "studentCode" };

  const joinCodeErr = validateJoinCodeFormat(joinCodeRaw);
  if (joinCodeErr) {
    return { error: joinCodeErr, field: "joinCode" };
  }

  if (!/^\d{6}$/.test(otp)) {
    return { error: "กรุณากรอกรหัส OTP ตัวเลข 6 หลักให้ครบถ้วน", field: "otp" };
  }

  const nameRes = validateDisplayName(fullNameRaw);
  if (!nameRes.ok) {
    return { error: nameRes.error, field: "fullName" };
  }
  const fullName = nameRes.normalized;

  const pwErr = validatePasswordPolicy(
    password,
    confirmPassword,
    parsed.data.studentCode
  );
  if (pwErr) return { error: pwErr, field: "password" };

  const requestIp = await getClientIp();
  if (await isRegistrationVerifyRateLimited(parsed.data.studentCode, requestIp)) {
    return {
      error:
        "มีการตรวจสอบข้อมูลไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง",
    };
  }

  const [track, latestOtp] = await Promise.all([
    findTrackByExactJoinCode(joinCodeRaw),
    prisma.emailOtpVerification.findFirst({
      where: {
        email: parsed.data.institutionalEmail,
        purpose: "REGISTER",
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (
    !track ||
    !track.term.isActive ||
    !track.isRegistrationOpen ||
    !doesStudentMatchTrack(parsed.data, track) ||
    !latestOtp ||
    latestOtp.trackId !== track.id
  ) {
    await recordRegistrationVerifyFailure(parsed.data.studentCode, requestIp);
    return {
      error:
        "ไม่สามารถยืนยันสิทธิ์ลงทะเบียนได้ กรุณาตรวจสอบข้อมูล (รวมถึงตัวพิมพ์ใหญ่–เล็กของรหัสเข้าห้องเรียน) หรือกดส่งรหัส OTP ใหม่อีกครั้ง",
    };
  }

  const now = new Date();
  const expectedHash = hashOtp(parsed.data.institutionalEmail, "REGISTER", otp);
  const passwordHash = await hashPassword(password);
  let createdUserId: string;

  try {
    const txRes = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          otpHash: string;
          attempts: number;
          expiresAt: Date;
          consumedAt: Date | null;
          trackId: string | null;
        }>
      >`
        SELECT id, "otpHash", attempts, "expiresAt", "consumedAt", "trackId"
        FROM "EmailOtpVerification"
        WHERE id = ${latestOtp.id}
        FOR UPDATE
      `;
      const locked = lockedRows[0];
      if (!locked || locked.consumedAt || locked.trackId !== track.id) {
        return {
          error: "รหัส OTP นี้ถูกใช้งานไปแล้วหรือไม่สามารถใช้ได้ กรุณาขอรหัสใหม่" as const,
          field: "otp" as const,
        };
      }
      if (locked.expiresAt < now) {
        return {
          error: "รหัส OTP หมดอายุแล้ว เกิน 10 นาที กรุณากดส่งรหัสอีกครั้ง" as const,
          field: "otp" as const,
        };
      }
      if (locked.attempts >= MAX_OTP_ATTEMPTS) {
        return {
          error: "กรอกรหัส OTP ผิดเกินจำนวนครั้งที่กำหนด กรุณากดส่งรหัสอีกครั้ง" as const,
          field: "otp" as const,
        };
      }

      if (!constantTimeHexEqual(expectedHash, locked.otpHash)) {
        const nextAttempts = locked.attempts + 1;
        await tx.emailOtpVerification.update({
          where: { id: locked.id },
          data: {
            attempts: nextAttempts,
            ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { consumedAt: now } : {}),
          },
        });
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        return {
          error:
            remaining > 0
              ? `รหัส OTP ไม่ถูกต้อง เหลือโอกาสอีก ${remaining} ครั้ง`
              : "กรอกรหัส OTP ผิดครบ 5 ครั้งแล้ว กรุณากดส่งรหัสอีกครั้ง",
          field: "otp" as const,
        };
      }

      await tx.emailOtpVerification.update({
        where: { id: locked.id },
        data: { consumedAt: now },
      });

      const duplicate = await tx.user.findFirst({
        where: {
          OR: [
            { studentCode: parsed.data.studentCode },
            { username: parsed.data.studentCode },
            { email: { equals: parsed.data.institutionalEmail, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      });
      if (duplicate) {
        return { error: "รหัสนักศึกษาหรืออีเมลนี้ถูกลงทะเบียนไว้แล้ว กรุณาเข้าสู่ระบบ" as const };
      }

      const newUser = await tx.user.create({
        data: {
          username: parsed.data.studentCode,
          password: passwordHash,
          name: fullName,
          role: "STUDENT",
          email: parsed.data.institutionalEmail,
          emailVerifiedAt: now,
          studentCode: parsed.data.studentCode,
          programLevel: track.level,
          majorCode: track.code,
          entryYear: parsed.data.entryYear,
          classroom: parsed.data.classroom,
          enrolledTrackId: track.id,
        },
        select: { id: true },
      });

      return { userId: newUser.id };
    });

    if ("error" in txRes) {
      return txRes;
    }
    createdUserId = txRes.userId;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "รหัสนักศึกษาหรืออีเมลนี้ถูกลงทะเบียนไว้ในระบบแล้ว กรุณาเข้าสู่ระบบ" };
    }
    throw err;
  }

  await clearRegistrationVerifyFailures(parsed.data.studentCode);

  try {
    revalidateTag("demo-users");
  } catch (err) {
    console.warn("Failed to revalidate demo-users after registration:", err);
  }
  revalidatePath("/", "layout");

  await issueSignedSessionCookie(createdUserId, passwordHash);
  redirect("/dashboard");
}

async function issueStudentPasswordResetOtp(params: {
  studentCodeRaw: string;
  requireExistingStudent: boolean;
}) {
  const parsed = parseStudentCode(params.studentCodeRaw);
  if (!parsed.ok) {
    return { error: parsed.error };
  }

  const requestIp = await getClientIp();
  const rateLimitErr = await checkOtpRateLimit({
    email: parsed.data.institutionalEmail,
    purpose: "RESET_PASSWORD",
    requestIp,
  });
  if (rateLimitErr) {
    return { error: rateLimitErr };
  }

  const student = await prisma.user.findFirst({
    where: {
      studentCode: parsed.data.studentCode,
      role: "STUDENT",
    },
    select: { id: true, name: true, email: true },
  });

  if (params.requireExistingStudent && !student) {
    return { error: "ไม่พบข้อมูลบัญชีนักศึกษาที่ใช้งานอยู่" };
  }

  // Always record throttle marker & return uniform response on unauthenticated reset
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(parsed.data.institutionalEmail, "RESET_PASSWORD", otp);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  const createdOtp = await prisma.$transaction(async (tx) => {
    await tx.emailOtpVerification.updateMany({
      where: {
        email: parsed.data.institutionalEmail,
        purpose: "RESET_PASSWORD",
        consumedAt: null,
      },
      data: { consumedAt: now },
    });

    return tx.emailOtpVerification.create({
      data: {
        email: parsed.data.institutionalEmail,
        studentCode: parsed.data.studentCode,
        purpose: "RESET_PASSWORD",
        otpHash,
        requestIp,
        expiresAt,
      },
      select: { id: true },
    });
  });

  let isConsoleDriver = false;
  if (student) {
    const mailRes = await sendOtpEmail({
      to: parsed.data.institutionalEmail,
      otp,
      purpose: "RESET_PASSWORD",
      studentName: student.name,
    });
    if (!mailRes.delivered) {
      try {
        await prisma.emailOtpVerification.delete({
          where: { id: createdOtp.id },
        });
      } catch (err) {
        console.warn("Failed to rollback undelivered reset OTP:", err);
      }
      return { error: mailRes.error || "ไม่สามารถส่งอีเมล OTP ได้ในขณะนี้" };
    }
    isConsoleDriver = mailRes.driver === "console";
  }

  return {
    success: true,
    email: parsed.data.institutionalEmail,
    cooldownSeconds: 60,
    devHint: isConsoleDriver,
  };
}

async function consumeOtpAndResetStudentPassword(params: {
  studentCodeRaw: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ error?: string; success?: true }> {
  const parsed = parseStudentCode(params.studentCodeRaw);
  if (!parsed.ok) return { error: parsed.error };

  const trimmedOtp = (params.otp || "").trim();
  if (!/^\d{6}$/.test(trimmedOtp)) {
    return { error: "กรุณากรอกรหัส OTP ตัวเลข 6 หลักให้ครบถ้วน" };
  }

  const pwErr = validatePasswordPolicy(
    params.newPassword,
    params.confirmPassword,
    parsed.data.studentCode
  );
  if (pwErr) return { error: pwErr };

  const student = await prisma.user.findFirst({
    where: {
      studentCode: parsed.data.studentCode,
      role: "STUDENT",
    },
    select: { id: true },
  });

  const latestOtp = await prisma.emailOtpVerification.findFirst({
    where: {
      email: parsed.data.institutionalEmail,
      purpose: "RESET_PASSWORD",
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!student || !latestOtp) {
    return { error: "รหัส OTP ไม่ถูกต้องหรือหมดอายุแล้ว กรุณาลองขอรหัสใหม่" };
  }

  const now = new Date();
  const expectedHash = hashOtp(
    parsed.data.institutionalEmail,
    "RESET_PASSWORD",
    trimmedOtp
  );
  const passwordHash = await hashPassword(params.newPassword);

  const txReset = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<
      Array<{
        id: string;
        otpHash: string;
        attempts: number;
        expiresAt: Date;
        consumedAt: Date | null;
      }>
    >`
      SELECT id, "otpHash", attempts, "expiresAt", "consumedAt"
      FROM "EmailOtpVerification"
      WHERE id = ${latestOtp.id}
      FOR UPDATE
    `;
    const locked = lockedRows[0];
    if (!locked || locked.consumedAt) {
      return { error: "รหัส OTP นี้ถูกใช้งานไปแล้ว กรุณาขอรหัสใหม่" };
    }
    if (locked.expiresAt < now) {
      return { error: "รหัส OTP หมดอายุแล้ว (เกิน 10 นาที) กรุณากดขอรหัส OTP ใหม่" };
    }
    if (locked.attempts >= MAX_OTP_ATTEMPTS) {
      return { error: "กรอกรหัส OTP ผิดเกินจำนวนครั้งที่กำหนด กรุณากดขอรหัส OTP ใหม่" };
    }

    if (!constantTimeHexEqual(expectedHash, locked.otpHash)) {
      const nextAttempts = locked.attempts + 1;
      await tx.emailOtpVerification.update({
        where: { id: locked.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { consumedAt: now } : {}),
        },
      });
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
      return {
        error:
          remaining > 0
            ? `รหัส OTP ไม่ถูกต้อง (เหลือโอกาสอีก ${remaining} ครั้ง)`
            : "กรอกรหัส OTP ผิดครบ 5 ครั้งแล้ว กรุณากดขอรหัส OTP ใหม่",
      };
    }

    await tx.emailOtpVerification.update({
      where: { id: locked.id },
      data: { consumedAt: now },
    });

    await tx.user.update({
      where: { id: student.id },
      data: {
        password: passwordHash,
        emailVerifiedAt: now,
      },
    });
    return { success: true as const };
  });

  if ("error" in txReset && txReset.error) {
    return { error: txReset.error };
  }

  await clearSessionCookies();
  return { success: true };
}

export async function requestPasswordResetOtpAction(formData: FormData) {
  const studentCodeRaw = (formData.get("studentCode") as string) || "";
  return issueStudentPasswordResetOtp({
    studentCodeRaw,
    requireExistingStudent: false,
  });
}

export async function verifyPasswordResetOtpAction(formData: FormData) {
  return consumeOtpAndResetStudentPassword({
    studentCodeRaw: (formData.get("studentCode") as string) || "",
    otp: (formData.get("otp") as string) || "",
    newPassword: (formData.get("newPassword") as string) || "",
    confirmPassword: (formData.get("confirmPassword") as string) || "",
  });
}

export async function requestOwnPasswordResetOtpAction() {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT" || !user.studentCode) {
    return {
      error: "ฟังก์ชันยืนยันผ่าน OTP รองรับเฉพาะบัญชีนักศึกษาที่มีรหัสนักศึกษา 11 หลักเท่านั้น",
    };
  }

  return issueStudentPasswordResetOtp({
    studentCodeRaw: user.studentCode,
    requireExistingStudent: true,
  });
}

export async function verifyOwnPasswordResetOtpAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT" || !user.studentCode) {
    return {
      error: "ฟังก์ชันยืนยันผ่าน OTP รองรับเฉพาะบัญชีนักศึกษาที่มีรหัสนักศึกษา 11 หลักเท่านั้น",
    };
  }

  const res = await consumeOtpAndResetStudentPassword({
    studentCodeRaw: user.studentCode,
    otp: (formData.get("otp") as string) || "",
    newPassword: (formData.get("newPassword") as string) || "",
    confirmPassword: (formData.get("confirmPassword") as string) || "",
  });

  if (res.error) {
    return { error: res.error };
  }

  return { success: true, requireRelogin: true };
}

/**
 * Allows an existing student from a prior academic term (e.g. retaking/re-enrolling)
 * to join an active term's CourseTrack using its joinCode.
 */
export async function enrollStudentInNewTermAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT") {
    return { error: "เฉพาะบัญชีนักศึกษาเท่านั้นที่สามารถเข้าร่วมห้องเรียนได้" };
  }

  const joinCodeRaw = (formData.get("joinCode") as string) || "";
  const joinCodeErr = validateJoinCodeFormat(joinCodeRaw);
  if (joinCodeErr) {
    return { error: joinCodeErr };
  }

  const requestIp = await getClientIp();
  const enrollRateKey = `enroll:${user.id}`;
  if (await isRegistrationVerifyRateLimited(enrollRateKey, requestIp)) {
    return {
      error: "มีการตรวจสอบรหัสห้องไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง",
    };
  }

  const track = await findTrackByExactJoinCode(joinCodeRaw);

  if (!track || !track.term.isActive || !track.isRegistrationOpen) {
    await recordRegistrationVerifyFailure(enrollRateKey, requestIp);
    return {
      error:
        "ไม่สามารถเข้าร่วมห้องเรียนได้ กรุณาตรวจสอบรหัสเข้าห้องเรียน (รวมถึงตัวพิมพ์ใหญ่–เล็ก) ให้ถูกต้อง หรือติดต่ออาจารย์ประจำวิชา",
    };
  }

  const activeGroupMembership = await prisma.groupMember.findFirst({
    where: {
      userId: user.id,
      status: "ACCEPTED",
      group: { termId: track.term.id },
    },
    select: { id: true },
  });
  if (activeGroupMembership) {
    return { error: "คุณมีกลุ่มโครงงานอยู่ในภาคเรียนปัจจุบันแล้ว ไม่สามารถเปลี่ยนห้องเรียนได้" };
  }

  if (user.studentCode && /^\d{11}$/.test(user.studentCode)) {
    const parsed = parseStudentCode(user.studentCode);
    if (!parsed.ok || !doesStudentMatchTrack(parsed.data, track)) {
      await recordRegistrationVerifyFailure(enrollRateKey, requestIp);
      return {
        error:
          "ไม่สามารถเข้าร่วมห้องเรียนได้ กรุณาตรวจสอบรหัสเข้าห้องเรียนให้ถูกต้อง หรือติดต่ออาจารย์ประจำวิชา",
      };
    }
  } else if (user.programLevel !== track.level || (user.majorCode && user.majorCode !== track.code)) {
    await recordRegistrationVerifyFailure(enrollRateKey, requestIp);
    return {
      error:
        "ไม่สามารถเข้าร่วมห้องเรียนได้ กรุณาตรวจสอบรหัสเข้าห้องเรียนให้ถูกต้อง หรือติดต่ออาจารย์ประจำวิชา",
    };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      enrolledTrackId: track.id,
      programLevel: track.level,
      majorCode: track.code,
    },
  });

  await clearRegistrationVerifyFailures(enrollRateKey);

  revalidatePath("/", "layout");
  return {
    success: true,
    trackLabel: `${getProgramLevelLabel(track.level)} • ${track.majorName} (${track.term.semester}/${track.term.academicYear})`,
  };
}
