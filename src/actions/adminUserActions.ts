"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/session";

export async function createStudentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่อผู้ใช้" };
  }

  const studentCode = (formData.get("studentCode") as string)?.trim();
  const name = (formData.get("name") as string)?.trim();
  const programLevel = ((formData.get("programLevel") as string) || "PVS").trim();
  const rawMajorCode = ((formData.get("majorCode") as string) || "PVS_PROG").trim();
  const majorCode = programLevel === "PVC" ? "PVC_ALL" : rawMajorCode;
  const department =
    (formData.get("department") as string)?.trim() || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์";
  const email = (formData.get("email") as string)?.trim() || `${studentCode}@student.college.ac.th`;
  const rawPassword = (formData.get("password") as string)?.trim() || "password123";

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

  const hashedPassword = await hashPassword(rawPassword);

  await prisma.user.create({
    data: {
      username: studentCode,
      password: hashedPassword,
      name,
      role: "STUDENT",
      studentCode,
      programLevel,
      majorCode,
      department,
      email,
    },
  });

  try {
    revalidateTag("demo-users");
  } catch {}
  revalidatePath("/", "layout");
  return { success: true };
}

export async function createTeacherAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่ออาจารย์" };
  }

  const username = (formData.get("username") as string)?.trim();
  const name = (formData.get("name") as string)?.trim();
  const role = (formData.get("role") as string) || "ADVISOR"; // "ADVISOR" or "INSTRUCTOR"
  const isDepartmentHead =
    formData.get("isDepartmentHead") === "true" || formData.get("isDepartmentHead") === "on";
  const email = (formData.get("email") as string)?.trim() || `${username}@college.ac.th`;
  const department =
    (formData.get("department") as string)?.trim() || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์";
  const expertise = (formData.get("expertise") as string)?.trim() || null;
  const rawPassword = (formData.get("password") as string)?.trim() || "password123";

  if (!username || !name) {
    return { error: "กรุณาระบุรหัสบัญชีอาจารย์และชื่อ-นามสกุล" };
  }

  const existing = await prisma.user.findUnique({
    where: { username },
  });

  if (existing) {
    return { error: `มีชื่อผู้ใช้ ${username} ในระบบแล้ว` };
  }

  if (isDepartmentHead) {
    const currentDeptHead = await prisma.user.findFirst({
      where: { isDepartmentHead: true },
      select: { id: true, name: true },
    });
    if (currentDeptHead) {
      return {
        error: `ไม่สามารถตั้งหัวหน้าแผนกซ้อนกันได้ ขณะนี้ ${currentDeptHead.name} ดำรงตำแหน่งหัวหน้าแผนกอยู่ กรุณาถอนตำแหน่งคนเดิมก่อน`,
      };
    }
  }

  const hashedPassword = await hashPassword(rawPassword);

  try {
    await prisma.user.create({
      data: {
        username,
        password: hashedPassword,
        name,
        role,
        isDepartmentHead,
        department,
        email,
        expertise,
      },
    });
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "P2002") {
      return { error: "ไม่สามารถบันทึกได้ เนื่องจากมีชื่อผู้ใช้ซ้ำหรือมีหัวหน้าแผนกวิชาอยู่แล้ว" };
    }
    throw err;
  }

  try {
    revalidateTag("demo-users");
  } catch {}
  revalidatePath("/", "layout");
  return { success: true };
}

export async function toggleDepartmentHeadAction(input: string | FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ปรับตำแหน่งหัวหน้าแผนกวิชา" };
  }

  const targetUserId =
    typeof input === "string"
      ? input.trim()
      : ((input.get("targetUserId") as string) || "").trim();

  if (!targetUserId) {
    return { error: "ไม่พบรหัสคณาจารย์ที่ต้องการปรับตำแหน่ง" };
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, name: true, role: true, isDepartmentHead: true },
  });

  if (!target || target.role === "STUDENT") {
    return { error: "ไม่พบข้อมูลคณาจารย์ที่ต้องการปรับตำแหน่ง" };
  }

  const nextState = !target.isDepartmentHead;

  // Enforce strictly ONE Department Head at a time: must revoke current head first
  if (nextState) {
    const existingHead = await prisma.user.findFirst({
      where: { isDepartmentHead: true, id: { not: target.id } },
      select: { id: true, name: true },
    });
    if (existingHead) {
      return {
        error: `ขณะนี้ ${existingHead.name} ดำรงตำแหน่งหัวหน้าแผนกวิชาอยู่แล้ว กรุณากด "ถอนหัวหน้าแผนก" จากท่านเดิมก่อน`,
      };
    }
  }

  try {
    await prisma.user.update({
      where: { id: targetUserId },
      data: { isDepartmentHead: nextState },
    });
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "P2002") {
      return {
        error: "มีผู้ดำรงตำแหน่งหัวหน้าแผนกวิชาอยู่แล้ว กรุณาถอนตำแหน่งคนเดิมก่อนตั้งคนใหม่",
      };
    }
    throw err;
  }

  try {
    revalidateTag("demo-users");
  } catch {}
  revalidatePath("/", "layout");
  return { success: true };
}

export async function updateCourseTrackConfigAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ตั้งค่าอาจารย์ประจำวิชาของสาขา" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const instructorId = (formData.get("instructorId") as string)?.trim() || null;

  if (!trackId) {
    return { error: "ไม่พบข้อมูลสาขางาน (CourseTrack)" };
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const track = await tx.courseTrack.findUnique({
      where: { id: trackId },
      select: { id: true, instructorId: true },
    });
    if (!track) {
      return { error: "ไม่พบสาขางานที่ระบุ" };
    }

    // If assigning a new instructor, ensure they do not currently hold active advised groups
    if (instructorId && instructorId !== track.instructorId) {
      const teacher = await tx.user.findUnique({
        where: { id: instructorId },
        include: {
          advisedGroups: { where: { isLocked: true }, select: { id: true } },
        },
      });
      if (!teacher || teacher.role === "STUDENT") {
        return { error: "ไม่พบข้อมูลอาจารย์ที่เลือก" };
      }
      if (teacher.advisedGroups.length > 0) {
        return {
          error: `ไม่สามารถตั้ง ${teacher.name} เป็นอาจารย์ประจำวิชาได้ เนื่องจากกำลังเป็นที่ปรึกษาโครงงานอยู่ ${teacher.advisedGroups.length} กลุ่ม (ตามกฎอาจารย์ประจำวิชาห้ามเป็นที่ปรึกษา)`,
        };
      }

      await tx.user.update({
        where: { id: instructorId },
        data: { role: "INSTRUCTOR" },
      });
    }

    const previousInstructorId = track.instructorId;

    await tx.courseTrack.update({
      where: { id: trackId },
      data: {
        instructorId,
        defenseSchedulingMode: "STUDENT_BOOKING",
      },
    });

    // If previous instructor no longer teaches any active track, convert role back to ADVISOR so they can advise groups
    if (previousInstructorId && previousInstructorId !== instructorId) {
      const remainingTracks = await tx.courseTrack.count({
        where: { instructorId: previousInstructorId, term: { isActive: true } },
      });
      if (remainingTracks === 0) {
        await tx.user.update({
          where: { id: previousInstructorId },
          data: { role: "ADVISOR" },
        });
      }
    }

    return { success: true };
  });

  if ("error" in txResult && txResult.error) {
    return txResult;
  }

  try {
    revalidateTag("demo-users");
  } catch {}
  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteUserAction(userId: string) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ลบผู้ใช้" };
  }

  if (userId === user.id) {
    return { error: "ไม่สามารถลบบัญชีตนเองได้" };
  }

  try {
    await prisma.user.delete({
      where: { id: userId },
    });
    try {
      revalidateTag("demo-users");
    } catch {}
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
