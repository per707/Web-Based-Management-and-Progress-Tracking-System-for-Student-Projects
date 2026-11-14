"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function createStudentAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่อผู้ใช้" };
  }

  const studentCode = (formData.get("studentCode") as string)?.trim();
  const name = (formData.get("name") as string)?.trim();
  const department = (formData.get("department") as string)?.trim() || "วิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ";
  const email = (formData.get("email") as string)?.trim() || `${studentCode}@student.ac.th`;
  const password = (formData.get("password") as string)?.trim() || "123456";

  if (!studentCode || !name) {
    return { error: "กรุณาระบุรหัสนักศึกษาและชื่อ-นามสกุล" };
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ username: studentCode }, { studentCode }],
    },
  });

  if (existing) {
    return { error: `มีรหัสนักศึกษา ${studentCode} ในระบบแล้ว` };
  }

  await prisma.user.create({
    data: {
      username: studentCode,
      password,
      name,
      role: "STUDENT",
      studentCode,
      department,
      email,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function createTeacherAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่ออาจารย์" };
  }

  const username = (formData.get("username") as string)?.trim();
  const name = (formData.get("name") as string)?.trim();
  const role = (formData.get("role") as string) || "ADVISOR"; // "ADVISOR" or "INSTRUCTOR"
  const email = (formData.get("email") as string)?.trim() || `${username}@university.ac.th`;
  const department = (formData.get("department") as string)?.trim() || "วิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ";
  const expertise = (formData.get("expertise") as string)?.trim() || null;
  const password = (formData.get("password") as string)?.trim() || "123456";

  if (!username || !name) {
    return { error: "กรุณาระบุรหัสบัญชีอาจารย์และชื่อ-นามสกุล" };
  }

  const existing = await prisma.user.findUnique({
    where: { username },
  });

  if (existing) {
    return { error: `มีชื่อผู้ใช้ ${username} ในระบบแล้ว` };
  }

  await prisma.user.create({
    data: {
      username,
      password,
      name,
      role,
      department,
      email,
      expertise,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteUserAction(userId: string) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ลบผู้ใช้" };
  }

  if (userId === user.id) {
    return { error: "ไม่สามารถลบบัญชีตนเองได้" };
  }

  try {
    await prisma.user.delete({
      where: { id: userId },
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch (err: any) {
    if (err.code === "P2003") {
      return {
        error: "ไม่สามารถลบผู้ใช้นี้ได้ เนื่องจากมีประวัติความเกี่ยวข้องกับกลุ่มโครงงาน ประวัติการตรวจ หรือข้อมูลเอกสารในระบบ",
      };
    }
    return { error: "เกิดข้อผิดพลาดในการลบผู้ใช้: " + (err.message || "Unknown error") };
  }
}

