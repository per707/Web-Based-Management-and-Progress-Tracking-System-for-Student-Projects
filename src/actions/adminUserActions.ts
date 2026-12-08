"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import {
  normalizeTeacherRole,
  validateStudentMajorSelection,
} from "@/lib/actionGuards";
import { deleteProtectedFile } from "@/lib/fileStorage";
import { isSuperAdmin } from "@/lib/permissions";
import { validateDisplayName } from "@/lib/profileValidation";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/session";
import { doesStudentMatchTrack, parseStudentCode } from "@/lib/studentCode";

function safeRevalidateDemoUsers() {
  try {
    revalidateTag("demo-users");
  } catch (err) {
    console.warn("Failed to revalidate demo-users tag:", err);
  }
}

export async function createStudentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่อผู้ใช้" };
  }

  const studentCodeRaw = (formData.get("studentCode") as string) || "";
  const nameRaw = (formData.get("name") as string) || "";
  const rawMajorCode = ((formData.get("majorCode") as string) || "").trim();
  const department =
    (formData.get("department") as string)?.trim() || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์";
  const rawPassword = ((formData.get("password") as string) || "").trim() || "password123";

  const parsedCode = parseStudentCode(studentCodeRaw);
  if (!parsedCode.ok) {
    return { error: parsedCode.error };
  }

  const nameRes = validateDisplayName(nameRaw);
  if (!nameRes.ok) {
    return { error: nameRes.error };
  }

  if (rawPassword.length < 6 || rawPassword.length > 72) {
    return { error: "รหัสผ่านเริ่มต้นต้องมีความยาวระหว่าง 6 ถึง 72 ตัวอักษร" };
  }

  const studentCode = parsedCode.data.studentCode;
  const email = (formData.get("email") as string)?.trim() || parsedCode.data.institutionalEmail;

  const [existing, activeLevelTracks] = await Promise.all([
    prisma.user.findFirst({
      where: {
        OR: [
          { username: studentCode },
          { studentCode },
          { email: { equals: email, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    }),
    prisma.courseTrack.findMany({
      where: {
        term: { isActive: true },
        level: parsedCode.data.programLevel,
      },
      select: {
        id: true,
        code: true,
        level: true,
        curriculumCode: true,
      },
    }),
  ]);

  if (existing) {
    return { error: `มีรหัสนักศึกษา ${studentCode} หรืออีเมลนี้ในระบบแล้ว` };
  }

  const matchedTrack =
    activeLevelTracks.find((tr) => doesStudentMatchTrack(parsedCode.data, tr)) || null;

  const resolvedMajorCheck = validateStudentMajorSelection(
    parsedCode.data.programLevel,
    matchedTrack?.code || parsedCode.data.defaultMajorCode || rawMajorCode
  );
  if (!resolvedMajorCheck.ok) {
    return { error: resolvedMajorCheck.error };
  }

  const hashedPassword = await hashPassword(rawPassword);

  try {
    await prisma.user.create({
      data: {
        username: studentCode,
        password: hashedPassword,
        name: nameRes.normalized,
        role: "STUDENT",
        studentCode,
        entryYear: parsedCode.data.entryYear,
        classroom: parsedCode.data.classroom,
        programLevel: resolvedMajorCheck.programLevel,
        majorCode: resolvedMajorCheck.majorCode,
        enrolledTrackId: matchedTrack?.id || null,
        department,
        email,
        emailVerifiedAt: new Date(),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: `มีรหัสนักศึกษา ${studentCode} หรืออีเมลนี้ในระบบแล้ว` };
    }
    throw err;
  }

  safeRevalidateDemoUsers();
  revalidatePath("/", "layout");
  return { success: true };
}

export async function createTeacherAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์จัดการรายชื่ออาจารย์" };
  }

  const username = (formData.get("username") as string)?.trim() || "";
  const nameRaw = (formData.get("name") as string) || "";
  const role = normalizeTeacherRole(formData.get("role") as string | null);
  const isDepartmentHead =
    formData.get("isDepartmentHead") === "true" || formData.get("isDepartmentHead") === "on";
  const email = (formData.get("email") as string)?.trim() || `${username}@college.ac.th`;
  const department =
    (formData.get("department") as string)?.trim() || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์";
  const expertise = (formData.get("expertise") as string)?.trim() || null;
  const rawPassword = ((formData.get("password") as string) || "").trim() || "password123";

  if (!username || !/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
    return {
      error:
        "รหัสบัญชีอาจารย์ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือ . _ - ความยาว 3–50 ตัวอักษร",
    };
  }

  const nameRes = validateDisplayName(nameRaw);
  if (!nameRes.ok) {
    return { error: nameRes.error };
  }

  if (!role) {
    return {
      error: "บทบาทอาจารย์ไม่ถูกต้อง (อนุญาตเฉพาะอาจารย์ที่ปรึกษาหรืออาจารย์ประจำวิชา)",
    };
  }

  if (rawPassword.length < 6 || rawPassword.length > 72) {
    return { error: "รหัสผ่านเริ่มต้นต้องมีความยาวระหว่าง 6 ถึง 72 ตัวอักษร" };
  }

  const existing = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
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
        name: nameRes.normalized,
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

  safeRevalidateDemoUsers();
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

  safeRevalidateDemoUsers();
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
      select: {
        id: true,
        instructorId: true,
        term: { select: { isActive: true } },
      },
    });
    if (!track) {
      return { error: "ไม่พบสาขางานที่ระบุ" };
    }

    // If assigning a new instructor, ensure they are a teacher (never STUDENT/ADMIN) and do not advise active groups
    if (instructorId && instructorId !== track.instructorId) {
      const teacher = await tx.user.findUnique({
        where: { id: instructorId },
        include: {
          advisedGroups: {
            where: {
              term: { isActive: true },
              OR: [{ isLocked: true }, { status: "PENDING_ADVISOR" }],
            },
            select: { id: true },
          },
        },
      });
      if (!teacher || teacher.role === "STUDENT" || teacher.role === "ADMIN" || teacher.isAdmin) {
        return { error: "ไม่สามารถตั้งบัญชีนักศึกษาหรือผู้ดูแลระบบเป็นอาจารย์ประจำวิชาได้" };
      }
      if (teacher.advisedGroups.length > 0) {
        return {
          error: `ไม่สามารถตั้ง ${teacher.name} เป็นอาจารย์ประจำวิชาได้ เนื่องจากกำลังเป็นที่ปรึกษาโครงงานอยู่ ${teacher.advisedGroups.length} กลุ่มในภาคเรียนปัจจุบัน (ตามกฎอาจารย์ประจำวิชาห้ามเป็นที่ปรึกษา)`,
        };
      }

      if (track.term.isActive) {
        await tx.user.update({
          where: { id: instructorId },
          data: { role: "INSTRUCTOR" },
        });
      }
    }

    const previousInstructorId = track.instructorId;

    await tx.courseTrack.update({
      where: { id: trackId },
      data: {
        instructorId,
        defenseSchedulingMode: "STUDENT_BOOKING",
      },
    });

    // If previous non-admin instructor no longer teaches any active track, convert role back to ADVISOR so they can advise groups
    if (previousInstructorId && previousInstructorId !== instructorId) {
      const remainingTracks = await tx.courseTrack.count({
        where: { instructorId: previousInstructorId, term: { isActive: true } },
      });
      if (remainingTracks === 0) {
        await tx.user.updateMany({
          where: {
            id: previousInstructorId,
            role: "INSTRUCTOR",
            isAdmin: false,
          },
          data: { role: "ADVISOR" },
        });
      }
    }

    return { success: true };
  });

  if ("error" in txResult && txResult.error) {
    return txResult;
  }

  safeRevalidateDemoUsers();
  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteUserAction(input: string | FormData) {
  const user = await getSessionUser();
  if (!user || !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์ลบผู้ใช้" };
  }

  const userId =
    typeof input === "string"
      ? input.trim()
      : ((input.get("userId") as string) || "").trim();

  if (!userId) {
    return { error: "ไม่พบรหัสผู้ใช้ที่ต้องการลบ" };
  }

  if (userId === user.id) {
    return { error: "ไม่สามารถลบบัญชีตนเองได้" };
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      isAdmin: true,
      avatarUrl: true,
      savedSignatureUrl: true,
      groupMemberships: {
        where: { status: "ACCEPTED" },
        select: { id: true },
        take: 1,
      },
      advisedGroups: {
        select: { id: true },
        take: 1,
      },
      instructedTracks: {
        where: { term: { isActive: true } },
        select: { id: true },
        take: 1,
      },
      expertTopicDefenses: {
        where: { status: { not: "PASSED" } },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!target) {
    return { error: "ไม่พบบัญชีผู้ใช้ที่ต้องการลบ" };
  }

  if (target.role === "ADMIN" || target.isAdmin) {
    return { error: "ไม่สามารถลบบัญชีผู้ดูแลระบบ (Admin) อื่นออกจากระบบได้" };
  }

  if (
    target.groupMemberships.length > 0 ||
    target.advisedGroups.length > 0 ||
    target.instructedTracks.length > 0 ||
    target.expertTopicDefenses.length > 0
  ) {
    return {
      error:
        "ไม่สามารถลบผู้ใช้นี้ได้ เนื่องจากยังมีกลุ่มโครงงาน หน้าที่อาจารย์ที่ปรึกษา สาขาวิชา หรือการสอบที่รับผิดชอบค้างอยู่ในระบบ",
    };
  }

  try {
    await prisma.user.delete({
      where: { id: userId },
    });
    if (target.avatarUrl) {
      await deleteProtectedFile(target.avatarUrl);
    }
    if (target.savedSignatureUrl) {
      await deleteProtectedFile(target.savedSignatureUrl);
    }
    safeRevalidateDemoUsers();
    revalidatePath("/", "layout");
    return { success: true };
  } catch (err: unknown) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "P2003") {
      return {
        error: "ไม่สามารถลบผู้ใช้นี้ได้ เนื่องจากมีประวัติความเกี่ยวข้องกับกลุ่มโครงงาน ประวัติการตรวจ หรือข้อมูลเอกสารในระบบ",
      };
    }
    console.error("Failed to delete user:", err);
    return { error: "เกิดข้อผิดพลาดในการลบผู้ใช้ กรุณาลองใหม่อีกครั้ง" };
  }
}
