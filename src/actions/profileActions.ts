"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { clearSessionCookies } from "@/lib/authCookie";
import { prisma } from "@/lib/prisma";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";
import { hashPassword, verifyPassword } from "@/lib/session";
import { validateTextLength } from "@/lib/textLimits";
import {
  MAX_BIO_LENGTH,
  MAX_EXPERTISE_LENGTH,
  PROFILE_TITLE_PREFIXES,
  composeAndValidateThaiName,
  validateDisplayName,
  validateLineId,
  validatePhone,
} from "@/lib/profileValidation";

export async function updateOwnProfileAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนแก้ไขข้อมูลส่วนตัว" };
  }

  const phoneRes = validatePhone(formData.get("phone") as string | null);
  if (!phoneRes.ok) {
    return { error: phoneRes.error };
  }

  const lineRes = validateLineId(formData.get("lineId") as string | null);
  if (!lineRes.ok) {
    return { error: lineRes.error };
  }

  let updatedName = user.name;
  const updateData: {
    name?: string;
    phone: string | null;
    lineId: string | null;
  } = {
    phone: phoneRes.normalized,
    lineId: lineRes.normalized,
  };

  if (user.role === "STUDENT") {
    const rawPrefix = ((formData.get("prefix") as string) || "").trim();
    const rawFirstName = formData.get("firstName") as string | null;
    const rawLastName = formData.get("lastName") as string | null;

    if (rawFirstName !== null || rawLastName !== null) {
      const nameRes = composeAndValidateThaiName({
        prefix: rawPrefix,
        firstName: rawFirstName || "",
        lastName: rawLastName || "",
      });
      if (!nameRes.ok) {
        return { error: nameRes.error };
      }
      updatedName = nameRes.normalized;
      updateData.name = nameRes.normalized;
    } else {
      const rawBody = ((formData.get("nameBody") as string) || "").trim();
      const rawFullName = ((formData.get("name") as string) || "").trim();

      let combinedName = rawFullName;
      if (rawBody) {
        const allowedPrefix = (
          PROFILE_TITLE_PREFIXES as readonly string[]
        ).includes(rawPrefix)
          ? rawPrefix
          : "นาย";
        combinedName = `${allowedPrefix}${rawBody}`;
      }

      const nameRes = validateDisplayName(combinedName);
      if (!nameRes.ok) {
        return { error: nameRes.error };
      }

      updatedName = nameRes.normalized;
      updateData.name = nameRes.normalized;
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: updateData,
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  try {
    revalidateTag("demo-users");
  } catch (err) {
    console.error("Failed to revalidate demo-users tag:", err);
  }

  return {
    success: true,
    name: updatedName,
    phone: phoneRes.normalized,
    lineId: lineRes.normalized,
  };
}

export async function changeOwnPasswordAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนเปลี่ยนรหัสผ่าน" };
  }

  const currentPassword = (formData.get("currentPassword") as string) || "";
  const newPassword = (formData.get("newPassword") as string) || "";
  const confirmPassword = (formData.get("confirmPassword") as string) || "";

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { error: "กรุณากรอกข้อมูลรหัสผ่านให้ครบทุกช่อง" };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      password: true,
      studentCode: true,
      username: true,
    },
  });

  if (!dbUser) {
    return { error: "ไม่พบข้อมูลบัญชีผู้ใช้" };
  }

  const { valid } = await verifyPassword(currentPassword, dbUser.password);
  if (!valid) {
    return { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" };
  }

  if (newPassword === currentPassword) {
    return { error: "รหัสผ่านใหม่ต้องแตกต่างจากรหัสผ่านปัจจุบัน" };
  }

  const policyError = validatePasswordPolicy(
    newPassword,
    confirmPassword,
    dbUser.studentCode || dbUser.username
  );
  if (policyError) {
    return { error: policyError };
  }

  const hashedPassword = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashedPassword },
  });

  await clearSessionCookies();
  return { success: true, requireRelogin: true };
}

export async function updateAdvisorProfileAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADVISOR") {
    return { error: "เฉพาะอาจารย์ผู้เชี่ยวชาญเท่านั้นที่มีสิทธิ์แก้ไขโปรไฟล์นี้" };
  }

  const expertise = (formData.get("expertise") as string)?.trim() || null;
  const bio = (formData.get("bio") as string)?.trim() || null;

  const expertiseErr = validateTextLength(
    expertise,
    MAX_EXPERTISE_LENGTH,
    "สาขาที่ชำนาญ"
  );
  if (expertiseErr) {
    return { error: expertiseErr };
  }

  const bioErr = validateTextLength(
    bio,
    MAX_BIO_LENGTH,
    "รายละเอียดแนวทางการรับเป็นที่ปรึกษา"
  );
  if (bioErr) {
    return { error: bioErr };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      expertise,
      bio,
    },
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  return { success: true };
}
