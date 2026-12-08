"use server";

// Group formation and Topic Defense server actions

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import {
  canExpertRespondToInvitation,
  canMutateDefenseScheduleOrExpert,
  canSubmitDefenseCondition,
  parseBangkokDateTimeInput,
} from "@/lib/actionGuards";
import { getActiveTermInstructorIds, resolveTrackForStudent } from "@/lib/academic";
import { isSuperAdmin, isDepartmentHeadUser, isGroupInstructor } from "@/lib/permissions";
import { saveProtectedUpload, deleteProtectedFile } from "@/lib/fileStorage";
import {
  MAX_COMMENT_LENGTH,
  MAX_TITLE_LENGTH,
  validateTextLength,
} from "@/lib/textLimits";
import { prisma } from "@/lib/prisma";

const ENGLISH_TITLE_REGEX = /^(?=.*[A-Za-z])[A-Za-z0-9\s.,:;'"+()\-_/&@#%?!]+$/;

function normalizeHttpUrl(raw?: string | null): { value: string | null; error?: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { value: null };
  if (trimmed.length > 1000) {
    return { value: null, error: "ลิงก์ยาวเกินกำหนด (สูงสุด 1,000 ตัวอักษร)" };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { value: null, error: "ลิงก์ต้องขึ้นต้นด้วย https:// หรือ http:// เท่านั้น" };
    }
    return { value: parsed.toString() };
  } catch {
    return { value: null, error: "รูปแบบลิงก์ URL ไม่ถูกต้อง (กรุณาขึ้นต้นด้วย https:// หรือ http://)" };
  }
}

async function checkCommitteeScheduleConflict(
  group: {
    id: string;
    advisorId: string | null;
    topicDefense: { expertId: string | null } | null;
    track: { instructorId: string | null } | null;
  },
  targetDate: Date,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string | null> {
  const committeeIds = Array.from(
    new Set(
      [
        group.advisorId,
        group.topicDefense?.expertId,
        group.track?.instructorId,
      ].filter((id): id is string => Boolean(id))
    )
  );
  if (committeeIds.length === 0) return null;

  const targetMs = targetDate.getTime();
  const windowStart = new Date(targetMs - 60 * 60 * 1000);
  const windowEnd = new Date(targetMs + 60 * 60 * 1000);

  const overlappingDefenses = await db.topicDefense.findMany({
    where: {
      groupId: { not: group.id },
      status: { in: ["SCHEDULED", "IN_PROGRESS"] },
      scheduledDate: {
        gt: windowStart,
        lt: windowEnd,
      },
      OR: [
        { group: { advisorId: { in: committeeIds } } },
        { expertId: { in: committeeIds }, expertStatus: "ACCEPTED" },
        { group: { track: { instructorId: { in: committeeIds } } } },
      ],
    },
    select: {
      scheduledDate: true,
      expertId: true,
      expertStatus: true,
      group: {
        select: {
          advisorId: true,
          track: { select: { instructorId: true } },
        },
      },
    },
  });

  if (overlappingDefenses.length === 0) return null;

  const firstConflict = overlappingDefenses[0];
  const conflictIds = new Set<string>();
  if (firstConflict.group.advisorId) conflictIds.add(firstConflict.group.advisorId);
  if (firstConflict.expertStatus === "ACCEPTED" && firstConflict.expertId) {
    conflictIds.add(firstConflict.expertId);
  }
  if (firstConflict.group.track?.instructorId) {
    conflictIds.add(firstConflict.group.track.instructorId);
  }

  const busyRoles: string[] = [];
  if (group.advisorId && conflictIds.has(group.advisorId)) {
    busyRoles.push("อาจารย์ที่ปรึกษา");
  }
  if (group.topicDefense?.expertId && conflictIds.has(group.topicDefense.expertId)) {
    busyRoles.push("อาจารย์ผู้เชี่ยวชาญ");
  }
  if (group.track?.instructorId && conflictIds.has(group.track.instructorId)) {
    busyRoles.push("อาจารย์ประจำวิชา");
  }

  const conflictTimeStr = firstConflict.scheduledDate
    ? firstConflict.scheduledDate.toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";

  return `วันและเวลานี้ชนกับคิวสอบของ${
    busyRoles.join(", ") || "คณะกรรมการ"
  } (เวลา ${conflictTimeStr} น.) กรุณาเลือกช่วงเวลาที่ห่างออกไปอย่างน้อย 60 นาที`;
}

export async function createProjectGroupAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  if (user.role !== "STUDENT") {
    return { error: "เฉพาะบัญชีนักศึกษาเท่านั้นที่สามารถสร้างกลุ่มโครงงานได้" };
  }

  const titleTh = (formData.get("titleTh") as string)?.trim();
  const titleEn = (formData.get("titleEn") as string)?.trim();

  if (!titleTh || !titleEn) {
    return { error: "กรุณาระบุชื่อโครงงานให้ครบทั้งภาษาไทยและภาษาอังกฤษ" };
  }

  const titleThErr = validateTextLength(titleTh, MAX_TITLE_LENGTH, "ชื่อโครงงานภาษาไทย");
  if (titleThErr) return { error: titleThErr };
  const titleEnErr = validateTextLength(titleEn, MAX_TITLE_LENGTH, "ชื่อโครงงานภาษาอังกฤษ");
  if (titleEnErr) return { error: titleEnErr };

  if (!ENGLISH_TITLE_REGEX.test(titleEn)) {
    return {
      error:
        "ชื่อโครงงานภาษาอังกฤษต้องระบุเป็นตัวอักษรภาษาอังกฤษเท่านั้น (สามารถใช้ตัวเลขและเครื่องหมายวรรคตอนทั่วไปได้ ห้ามใช้ภาษาไทยหรือภาษาอื่น)",
    };
  }

  // Automatically inherit term & track from student's enrolledTrackId first (prevents mixing across academic years)
  let activeTerm: { id: string; academicYear: string; semester: number } | null = null;
  let resolvedTrack: { id: string; termId: string; code: string; level: string } | null = null;

  if (user.enrolledTrackId) {
    const enrolled = await prisma.courseTrack.findUnique({
      where: { id: user.enrolledTrackId },
      include: { term: { select: { id: true, academicYear: true, semester: true } } },
    });
    if (enrolled) {
      resolvedTrack = enrolled;
      activeTerm = enrolled.term;
    }
  }

  if (!resolvedTrack || !activeTerm) {
    const fallback = await resolveTrackForStudent({
      programLevel: user.programLevel,
      majorCode: user.majorCode,
    });
    activeTerm = fallback.term;
    resolvedTrack = fallback.track;
  }
  const year = activeTerm?.academicYear || "2569";
  const prefix = `PRJ-${year}-`;
  const lockYear = parseInt(year, 10) || 2569;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      // Serialize group code issuance per academic year within this transaction
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1001, CAST(${lockYear} AS INTEGER))`;

      const existingMembership = await tx.groupMember.findFirst({
        where: { userId: user.id, status: "ACCEPTED" },
        select: { id: true },
      });
      if (existingMembership) {
        return { error: "คุณมีกลุ่มโครงงานอยู่แล้ว ไม่สามารถสร้างกลุ่มซ้ำได้" };
      }

      const maxRows = await tx.$queryRaw<Array<{ max_num: number | null }>>`
        SELECT MAX(
          CAST(SUBSTRING("projectCode" FROM 'PRJ-[0-9]+-([0-9]+)$') AS INTEGER)
        ) AS max_num
        FROM "ProjectGroup"
        WHERE "projectCode" LIKE ${prefix + "%"}
      `;
      const nextNum = Number(maxRows[0]?.max_num ?? 0) + 1;
      const projectCode = `${prefix}${String(nextNum).padStart(3, "0")}`;

      await tx.projectGroup.create({
        data: {
          projectCode,
          titleTh,
          titleEn,
          status: "FORMING",
          isLocked: false,
          termId: activeTerm?.id || null,
          trackId: resolvedTrack?.id || null,
          members: {
            create: {
              userId: user.id,
              roleInGroup: "LEADER",
              status: "ACCEPTED",
            },
          },
        },
      });

      // Clean up any remaining pending invitations for this student
      await tx.groupMember.deleteMany({
        where: { userId: user.id, status: "PENDING" },
      });

      return { success: true };
    });

    if ("error" in txResult && txResult.error) {
      return txResult;
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return {
        error: "คุณมีกลุ่มโครงงานอยู่แล้ว หรือรหัสกลุ่มถูกสร้างพร้อมกัน กรุณารีเฟรชและลองใหม่อีกครั้ง",
      };
    }
    throw err;
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function updateProjectGroupAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const titleTh = (formData.get("titleTh") as string)?.trim();
  const titleEn = (formData.get("titleEn") as string)?.trim();

  if (!groupId || !titleTh || !titleEn) {
    return { error: "กรุณาระบุชื่อโครงงานให้ครบทั้งภาษาไทยและภาษาอังกฤษ" };
  }

  const titleThErr = validateTextLength(titleTh, MAX_TITLE_LENGTH, "ชื่อโครงงานภาษาไทย");
  if (titleThErr) return { error: titleThErr };
  const titleEnErr = validateTextLength(titleEn, MAX_TITLE_LENGTH, "ชื่อโครงงานภาษาอังกฤษ");
  if (titleEnErr) return { error: titleEnErr };

  if (!ENGLISH_TITLE_REGEX.test(titleEn)) {
    return {
      error:
        "ชื่อโครงงานภาษาอังกฤษต้องระบุเป็นตัวอักษรภาษาอังกฤษเท่านั้น (สามารถใช้ตัวเลขและเครื่องหมายวรรคตอนทั่วไปได้ ห้ามใช้ภาษาไทยหรือภาษาอื่น)",
    };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      topicDefense: { select: { status: true } },
    },
  });

  if (!group) {
    return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  }

  const isMember = group.members.some((m) => m.userId === user.id);
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์แก้ไขข้อมูลกลุ่มโครงงานนี้" };
  }

  if (group.topicDefense?.status === "PASSED" && !isSuperAdmin(user)) {
    return {
      error: "โครงงานผ่านการสอบนำเสนอหัวข้อ (ทค.1) สมบูรณ์แล้ว ไม่สามารถแก้ไขชื่อโครงงานได้",
    };
  }

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: {
      titleTh,
      titleEn,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function leaveGroupAction(groupId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  if (group.isLocked) {
    return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว ไม่สามารถออกจากกลุ่มได้" };
  }

  const currentMembership = group.members.find((m) => m.userId === user.id);
  if (!currentMembership) {
    return { error: "คุณไม่ได้เป็นสมาชิกในกลุ่มนี้" };
  }

  if (currentMembership.roleInGroup === "LEADER") {
    return {
      error: "หัวหน้าโครงงานไม่สามารถกดออกจากกลุ่มได้ หากต้องการยกเลิกกลุ่มโปรดใช้ปุ่ม 'ยุบกลุ่ม'",
    };
  }

  // Normal member leaves
  await prisma.groupMember.delete({
    where: { id: currentMembership.id },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function removeMemberAction(groupId: string, targetUserId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  if (group.isLocked) {
    return { error: "กลุ่มมีอาจารย์ที่ปรึกษาแล้ว ไม่สามารถแก้ไขสมาชิกได้" };
  }

  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่มีสิทธิ์ลบสมาชิก" };
  }

  if (targetUserId === user.id) {
    return { error: "หัวหน้ากลุ่มไม่สามารถลบตัวเองได้ (กรุณาใช้ปุ่มออกจากกลุ่มหรือยุบกลุ่ม)" };
  }

  const targetMembership = group.members.find((m) => m.userId === targetUserId);
  if (targetMembership) {
    if (targetMembership.roleInGroup === "LEADER") {
      return { error: "ไม่สามารถลบหัวหน้ากลุ่มออกจากกลุ่มโครงงานได้" };
    }
    const deleted = await prisma.groupMember.deleteMany({
      where: {
        id: targetMembership.id,
        roleInGroup: { not: "LEADER" },
        group: { isLocked: false },
      },
    });
    if (deleted.count === 0) {
      return { error: "ไม่สามารถลบสมาชิกได้เนื่องจากกลุ่มถูกล็อกแล้วหรือข้อมูลถูกเปลี่ยนแปลง" };
    }
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function cancelInvitationAction(membershipId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const membership = await prisma.groupMember.findUnique({
    where: { id: membershipId },
    include: { group: { include: { members: true } } },
  });

  if (!membership || membership.status !== "PENDING") {
    return { error: "ไม่พบคำเชิญที่รอดำเนินการ" };
  }

  if (membership.group.isLocked) {
    return { error: "กลุ่มนี้มีอาจารย์ที่ปรึกษาแล้ว ไม่สามารถแก้ไขคำเชิญได้" };
  }

  const isLeader = membership.group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่สามารถยกเลิกคำเชิญได้" };
  }

  await prisma.groupMember.delete({
    where: { id: membershipId },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function disbandProjectGroupAction(groupId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: true,
      submissions: { select: { filePath: true, signedBackupUrl: true } },
      topicDefense: {
        select: {
          tk1FileUrl: true,
          tk1SignedBackupUrl: true,
          presentationUrl: true,
          conditionFile: true,
        },
      },
      assignmentSubmissions: {
        include: { items: { select: { filePath: true } } },
      },
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  if (group.isLocked) {
    return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว ไม่สามารถยุบกลุ่มได้" };
  }

  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่มีสิทธิ์ยุบกลุ่มโครงงาน" };
  }

  const filesToDelete = new Set<string>();
  for (const sub of group.submissions) {
    if (sub.filePath) filesToDelete.add(sub.filePath);
    if (sub.signedBackupUrl) filesToDelete.add(sub.signedBackupUrl);
  }
  if (group.topicDefense) {
    for (const fp of [
      group.topicDefense.tk1FileUrl,
      group.topicDefense.tk1SignedBackupUrl,
      group.topicDefense.presentationUrl,
      group.topicDefense.conditionFile,
    ]) {
      if (fp) filesToDelete.add(fp);
    }
  }
  for (const asg of group.assignmentSubmissions) {
    for (const item of asg.items) {
      if (item.filePath) filesToDelete.add(item.filePath);
    }
  }

  try {
    const txRes = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string; isLocked: boolean }>>`
        SELECT id, "isLocked" FROM "ProjectGroup"
        WHERE id = ${groupId}
        FOR UPDATE
      `;
      const locked = lockedRows[0];
      if (!locked) {
        return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
      }
      if (locked.isLocked) {
        return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว ไม่สามารถยุบกลุ่มได้" };
      }
      await tx.projectGroup.delete({ where: { id: groupId } });
      return { success: true };
    });
    if ("error" in txRes && txRes.error) {
      return txRes;
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return { error: "ไม่พบข้อมูลกลุ่มโครงงาน (อาจถูกยุบไปแล้ว)" };
    }
    throw err;
  }

  for (const fp of filesToDelete) {
    await deleteProtectedFile(fp);
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function inviteMemberAction(groupId: string, studentCode: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, track: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.isLocked) return { error: "กลุ่มนี้มีอาจารย์ที่ปรึกษาแล้ว ไม่สามารถเพิ่มสมาชิกได้อีก" };

  // Only accepted leader of this group can invite
  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้าโครงงานเท่านั้นที่มีสิทธิ์เชิญสมาชิกเข้ากลุ่ม" };
  }

  const targetStudent = await prisma.user.findFirst({
    where: { studentCode: studentCode.trim(), role: "STUDENT" },
    include: {
      enrolledTrack: { select: { termId: true } },
    },
  });

  if (!targetStudent) {
    return { error: `ไม่พบนักศึกษารหัส ${studentCode}` };
  }

  // Enforce same AcademicTerm (prevents mixing students from different enrollment years)
  const targetTermId = targetStudent.enrolledTrack?.termId || null;
  if (group.termId && targetTermId && group.termId !== targetTermId) {
    return {
      error: "ไม่สามารถเชิญนักศึกษาต่างภาคเรียนหรือคนละปีการศึกษาเข้ากลุ่มเดียวกันได้",
    };
  }

  // Enforce same program level (PVC with PVC, PVS with PVS; cross-major within same level IS allowed!)
  const groupLevel = group.track?.level || user.programLevel;
  if (groupLevel && targetStudent.programLevel && targetStudent.programLevel !== groupLevel) {
    return {
      error: "ไม่สามารถเชิญสมาชิกข้ามระดับชั้นได้ (ต้องอยู่ระดับ ปวช. หรือ ปวส. เดียวกัน แต่จับกลุ่มข้ามสาขาในระดับเดียวกันได้)",
    };
  }

  // Check if target is already in another group
  const alreadyInGroup = await prisma.groupMember.findFirst({
    where: { userId: targetStudent.id, status: "ACCEPTED" },
  });
  if (alreadyInGroup) {
    return { error: `นักศึกษารหัส ${studentCode} มีกลุ่มโครงงานอยู่แล้ว` };
  }

  // Check if already invited
  const existingInvite = await prisma.groupMember.findUnique({
    where: {
      groupId_userId: {
        groupId,
        userId: targetStudent.id,
      },
    },
  });

  if (existingInvite) {
    return { error: "ส่งคำเชิญให้นักศึกษาท่านนี้แล้ว" };
  }

  try {
    await prisma.groupMember.create({
      data: {
        groupId,
        userId: targetStudent.id,
        roleInGroup: "MEMBER",
        status: "PENDING", // Requires acceptance
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "ส่งคำเชิญให้นักศึกษาท่านนี้แล้ว" };
    }
    throw err;
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function respondInvitationAction(membershipId: string, accept: boolean) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  let txResult: { error?: string; success?: boolean };
  try {
    txResult = await prisma.$transaction(async (tx) => {
      const membership = await tx.groupMember.findUnique({
        where: { id: membershipId },
        include: { group: { include: { track: true } } },
      });

      if (!membership || membership.userId !== user.id) {
        return { error: "ไม่พบคำเชิญหรือคุณไม่มีสิทธิ์ตอบรับคำเชิญนี้" };
      }

      if (membership.status !== "PENDING") {
        return { error: "คำเชิญนี้ได้รับการดำเนินการไปแล้ว" };
      }

      if (accept) {
        // 1. Check if group is already locked or not in FORMING state
        if (membership.group.isLocked || membership.group.status !== "FORMING") {
          // Auto-delete stale invitation so it doesn't linger
          await tx.groupMember.delete({ where: { id: membershipId } });
          return {
            error: "คำเชิญนี้หมดอายุแล้ว เนื่องจากกลุ่มโครงงานดังกล่าวได้แต่งตั้งอาจารย์ที่ปรึกษาและล็อกสมาชิกแล้ว",
          };
        }

        // Enforce same AcademicTerm and program level (cross-major within same level & term is allowed)
        if (membership.group.termId && user.enrolledTrackId) {
          const responderTrack = await tx.courseTrack.findUnique({
            where: { id: user.enrolledTrackId },
            select: { termId: true },
          });
          if (responderTrack?.termId && responderTrack.termId !== membership.group.termId) {
            await tx.groupMember.delete({ where: { id: membershipId } });
            return {
              error: "ไม่สามารถตอบรับคำเชิญข้ามภาคเรียนหรือคนละปีการศึกษาได้",
            };
          }
        }

        const groupLevel = membership.group.track?.level;
        if (groupLevel && user.programLevel && user.programLevel !== groupLevel) {
          await tx.groupMember.delete({ where: { id: membershipId } });
          return {
            error: "ไม่สามารถตอบรับคำเชิญข้ามระดับชั้นได้ (ต้องอยู่ระดับ ปวช. หรือ ปวส. เดียวกัน)",
          };
        }

        // 2. Check if group has already passed or requested topic defense
        const defense = await tx.topicDefense.findUnique({
          where: { groupId: membership.groupId },
        });
        if (defense && defense.status === "PASSED") {
          await tx.groupMember.delete({ where: { id: membershipId } });
          return {
            error: "กลุ่มโครงงานนี้ผ่านการสอบนำเสนอหัวข้อแล้ว ไม่สามารถเข้าร่วมกลุ่มย้อนหลังได้",
          };
        }

        // 3. Check if user already accepted another group
        const alreadyInGroup = await tx.groupMember.findFirst({
          where: { userId: user.id, status: "ACCEPTED" },
        });
        if (alreadyInGroup) {
          return { error: "คุณมีกลุ่มโครงงานอยู่แล้ว ไม่สามารถตอบรับคำเชิญอื่นได้" };
        }

        await tx.groupMember.update({
          where: { id: membershipId },
          data: { status: "ACCEPTED" },
        });

        // Clean up all other pending invitations for this user
        await tx.groupMember.deleteMany({
          where: {
            userId: user.id,
            status: "PENDING",
          },
        });
      } else {
        const deleted = await tx.groupMember.deleteMany({
          where: {
            id: membershipId,
            userId: user.id,
            status: "PENDING",
          },
        });
        if (deleted.count === 0) {
          return { error: "คำเชิญนี้ได้รับการดำเนินการไปแล้ว" };
        }
      }

      return { success: true };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "คุณมีกลุ่มโครงงานอยู่แล้ว ไม่สามารถตอบรับคำเชิญอื่นได้" };
    }
    throw err;
  }

  if (txResult.error) return txResult;

  revalidatePath("/", "layout");
  return { success: true };
}

export async function requestAdvisorAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const advisorId = (formData.get("advisorId") as string)?.trim();
  const tk1Note = (formData.get("tk1Note") as string)?.trim() || "";
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;

  if (!groupId || !advisorId) {
    return { error: "ข้อมูลกลุ่มหรืออาจารย์ที่ปรึกษาไม่ครบถ้วน" };
  }

  const tk1NoteErr = validateTextLength(tk1Note, MAX_COMMENT_LENGTH, "ข้อความถึงอาจารย์ที่ปรึกษา");
  if (tk1NoteErr) return { error: tk1NoteErr };

  const [group, advisorUser, activeInstructorIds] = await Promise.all([
    prisma.projectGroup.findUnique({
      where: { id: groupId },
      include: {
        members: { include: { user: true } },
        topicDefense: true,
      },
    }),
    prisma.user.findUnique({
      where: { id: advisorId },
      select: { id: true, role: true, isAdmin: true },
    }),
    getActiveTermInstructorIds(),
  ]);

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.isLocked) return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว" };

  if (
    !advisorUser ||
    advisorUser.role === "STUDENT" ||
    advisorUser.role === "INSTRUCTOR" ||
    advisorUser.isAdmin ||
    activeInstructorIds.has(advisorId)
  ) {
    return {
      error: "ไม่สามารถเลือกอาจารย์ประจำวิชา (ทั้งระดับ ปวช. และ ปวส.) หรือผู้ดูแลระบบ เป็นอาจารย์ที่ปรึกษาได้",
    };
  }

  // Only accepted leader can request advisor
  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้าโครงงานเท่านั้นที่มีสิทธิ์ยื่นขออาจารย์ที่ปรึกษา" };
  }

  const hasPendingMembers = group.members.some((m) => m.status === "PENDING");
  if (hasPendingMembers) {
    return { error: "สมาชิกทุกคนต้องกดยอมรับเข้าร่วมกลุ่มให้ครบก่อน จึงจะยื่นขออาจารย์ที่ปรึกษาได้" };
  }

  const previousTk1Url = group.topicDefense?.tk1FileUrl || null;

  if (!file || file.size === 0) {
    return {
      error: "กรุณาแนบไฟล์แบบเสนอหัวข้อ (ทค.1) รูปแบบ .pdf ที่ตรวจสอบแล้วก่อนกดส่ง",
    };
  }

  const uploaded = await saveProtectedUpload({
    file,
    prefix: `tk1_${groupId}`,
    pdfOnly: true,
  });
  if ("error" in uploaded) {
    return { error: uploaded.error };
  }
  const nextTk1FileUrl = uploaded.filePath;
  const nextTk1FileName = uploaded.fileName;

  const txReq = await prisma.$transaction(async (tx) => {
    const updatedGroup = await tx.projectGroup.updateMany({
      where: {
        id: groupId,
        isLocked: false,
        status: "FORMING",
      },
      data: {
        advisorId,
        status: "PENDING_ADVISOR",
      },
    });
    if (updatedGroup.count === 0) {
      return {
        error: "สถานะกลุ่มมีการเปลี่ยนแปลงแล้ว ไม่สามารถยื่นขออาจารย์ที่ปรึกษาได้ กรุณารีเฟรชหน้าจอ",
      };
    }

    await tx.topicDefense.upsert({
      where: { groupId },
      create: {
        groupId,
        status: "WAITING_TK1",
        tk1Status: "NOT_SUBMITTED",
        tk1FileUrl: nextTk1FileUrl,
        tk1FileName: nextTk1FileName,
        tk1Note: tk1Note || null,
      },
      update: {
        status: "WAITING_TK1",
        tk1Status: "NOT_SUBMITTED",
        tk1FileUrl: nextTk1FileUrl,
        tk1FileName: nextTk1FileName,
        tk1Note: tk1Note || group.topicDefense?.tk1Note || null,
      },
    });
    return { success: true };
  });

  if ("error" in txReq && txReq.error) {
    await deleteProtectedFile(nextTk1FileUrl);
    return txReq;
  }

  if (
    previousTk1Url &&
    nextTk1FileUrl &&
    previousTk1Url !== nextTk1FileUrl &&
    previousTk1Url !== group.topicDefense?.tk1SignedBackupUrl
  ) {
    await deleteProtectedFile(previousTk1Url);
  }

  // Advisors rely on live sidebar badge (/advisor/requests) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function cancelAdvisorRequestAction(groupId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.isLocked) return { error: "อาจารย์ตอบรับแล้ว ไม่สามารถยกเลิกคำขอได้" };

  // Only accepted leader can cancel advisor request
  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้าโครงงานเท่านั้นที่มีสิทธิ์ยกเลิกคำขออาจารย์ที่ปรึกษา" };
  }

  const canceled = await prisma.projectGroup.updateMany({
    where: {
      id: groupId,
      isLocked: false,
      status: "PENDING_ADVISOR",
    },
    data: {
      advisorId: null,
      status: "FORMING",
    },
  });
  if (canceled.count === 0) {
    return { error: "สถานะคำขออาจารย์ที่ปรึกษามีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function advisorRespondAction(groupId: string, accept: boolean) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const txResult = await prisma.$transaction(async (tx) => {
    const group = await tx.projectGroup.findUnique({
      where: { id: groupId },
      include: { members: true },
    });

    if (!group || group.advisorId !== user.id) {
      return { error: "เฉพาะอาจารย์ที่ปรึกษาที่ได้รับการร้องขอเท่านั้นที่มีสิทธิ์ตอบรับกลุ่มนี้" };
    }

    if (group.isLocked || group.status !== "PENDING_ADVISOR") {
      return { error: "คำขอนี้ถูกดำเนินการไปแล้ว หรือกลุ่มได้รับการยืนยันเป็นที่ปรึกษาแล้ว" };
    }

    if (accept) {
      const updated = await tx.projectGroup.updateMany({
        where: {
          id: groupId,
          advisorId: user.id,
          status: "PENDING_ADVISOR",
          isLocked: false,
        },
        data: {
          status: "ADVISOR_ACCEPTED",
          isLocked: true,
        },
      });
      if (updated.count === 0) {
        return { error: "คำขอนี้ถูกดำเนินการไปแล้ว หรือกลุ่มได้รับการยืนยันเป็นที่ปรึกษาแล้ว" };
      }

      await tx.topicDefense.upsert({
        where: { groupId },
        create: {
          groupId,
          status: "WAITING_TK1",
          tk1Status: "NOT_SUBMITTED",
        },
        update: {},
      });

      await tx.groupMember.deleteMany({
        where: {
          groupId,
          status: "PENDING",
        },
      });

      return { success: true, accepted: true, members: group.members };
    }

    const declined = await tx.projectGroup.updateMany({
      where: {
        id: groupId,
        advisorId: user.id,
        status: "PENDING_ADVISOR",
        isLocked: false,
      },
      data: {
        advisorId: null,
        status: "FORMING",
        isLocked: false,
      },
    });
    if (declined.count === 0) {
      return { error: "คำขอนี้ถูกดำเนินการไปแล้ว หรือกลุ่มได้รับการยืนยันเป็นที่ปรึกษาแล้ว" };
    }

    return { success: true, accepted: false, members: group.members };
  });

  if ("error" in txResult && txResult.error) {
    return { error: txResult.error };
  }

  if (txResult.accepted) {
    // Notify all accepted members in one batched insert
    const acceptedMembers = (txResult.members || []).filter((m) => m.status === "ACCEPTED");
    if (acceptedMembers.length > 0) {
      await prisma.notification.createMany({
        data: acceptedMembers.map((m) => ({
          userId: m.userId,
          title: "อาจารย์ที่ปรึกษากดยอมรับกลุ่มแล้ว (ผ่าน ทค.1 ด่านที่ 1/3) 🎉",
          message: `${user.name} ได้ตอบรับเป็นที่ปรึกษาแล้ว ขั้นตอนถัดไป: ยื่นขออนุมัติแบบเสนอหัวข้อ (ทค.1) ให้อาจารย์ประจำวิชาและหัวหน้าแผนกพิจารณา`,
          link: "/defense",
        })),
      });
    }
  } else {
    // Notify all members in one batched insert
    const members = txResult.members || [];
    if (members.length > 0) {
      await prisma.notification.createMany({
        data: members.map((m) => ({
          userId: m.userId,
          title: "อาจารย์ปฏิเสธคำขอเป็นที่ปรึกษา",
          message: `${user.name} ได้ปฏิเสธคำขอเป็นที่ปรึกษาโครงงาน ท่านสามารถเลือกยื่นขออาจารย์ท่านอื่นหรือยื่นใหม่ได้`,
          link: "/group",
        })),
      });
    }
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentSubmitTk1Action(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const tk1Note = (formData.get("tk1Note") as string)?.trim() || "";
  const usePreparedFile = formData.get("usePreparedFile") === "1";
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const tk1NoteErr = validateTextLength(tk1Note, MAX_COMMENT_LENGTH, "คำชี้แจงประกอบ ทค.1");
  if (tk1NoteErr) return { error: tk1NoteErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: true,
      topicDefense: true,
      track: { select: { id: true, instructorId: true } },
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!group.advisorId || !group.isLocked) {
    return { error: "ต้องมีอาจารย์ที่ปรึกษากดยอมรับกลุ่มก่อน จึงจะยื่นขออนุมัติ ทค.1 ได้" };
  }

  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ยื่นคำร้อง ทค.1" };
  }

  const currentTk1Status = group.topicDefense?.tk1Status || "NOT_SUBMITTED";
  if (currentTk1Status === "APPROVED") {
    return { error: "แบบเสนอหัวข้อ ทค.1 ของกลุ่มท่านได้รับการอนุมัติครบ 3 ท่านเรียบร้อยแล้ว" };
  }
  if (["PENDING_INSTRUCTOR", "PENDING_DEPT_HEAD"].includes(currentTk1Status)) {
    return { error: "คำร้อง ทค.1 กำลังอยู่ระหว่างการพิจารณาของอาจารย์ กรุณารอผลการตรวจสอบ" };
  }

  const previousTk1Url = group.topicDefense?.tk1FileUrl || null;
  const backupSignedUrl = group.topicDefense?.tk1SignedBackupUrl || null;
  let tk1FileUrl: string;
  let tk1FileName: string;

  if (file && file.size > 0) {
    if (currentTk1Status === "INSTRUCTOR_APPROVED") {
      return {
        error:
          "เอกสาร ทค.1 ผ่านการลงนามจากอาจารย์ที่ปรึกษาและอาจารย์ประจำวิชาแล้ว กรุณาส่งต่อไฟล์ที่มีลายเซ็นเดิมไปยังหัวหน้าแผนก (หากต้องการแก้ไขไฟล์ใหม่ กรุณาติดต่ออาจารย์ประจำวิชา)",
      };
    }
    const uploaded = await saveProtectedUpload({
      file,
      prefix: `tk1_${groupId}`,
      pdfOnly: true,
    });
    if ("error" in uploaded) {
      return { error: uploaded.error };
    }
    tk1FileUrl = uploaded.filePath;
    tk1FileName = uploaded.fileName;
  } else if (
    usePreparedFile &&
    ["NOT_SUBMITTED", "INSTRUCTOR_APPROVED"].includes(currentTk1Status)
  ) {
    const preparedUrl = previousTk1Url || backupSignedUrl;
    if (!preparedUrl || !preparedUrl.toLowerCase().endsWith(".pdf")) {
      return {
        error: "ไม่พบไฟล์ ทค.1 ที่เตรียมไว้ กรุณาแนบไฟล์ .pdf ใหม่ก่อนกดส่ง",
      };
    }
    tk1FileUrl = preparedUrl;
    tk1FileName = group.topicDefense?.tk1FileName || "ทค.1.pdf";
  } else {
    return {
      error: "กรุณาแนบไฟล์แบบเสนอหัวข้อ (ทค.1) รูปแบบ .pdf ที่ตรวจสอบแล้วก่อนกดส่ง",
    };
  }

  // Prepared by Instructor (2/3) or returned for changes by Dept Head -> send to Dept Head (3/3)
  const nextTk1Status =
    currentTk1Status === "INSTRUCTOR_APPROVED" ||
    currentTk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
      ? "PENDING_DEPT_HEAD"
      : "PENDING_INSTRUCTOR";

  const uploadedNewFile = Boolean(file && file.size > 0);
  if (group.topicDefense) {
    const updatedTk1 = await prisma.topicDefense.updateMany({
      where: {
        groupId,
        tk1Status: currentTk1Status,
      },
      data: {
        status: "WAITING_TK1",
        tk1Status: nextTk1Status,
        tk1SubmittedAt: new Date(),
        tk1FileUrl,
        tk1FileName,
        tk1Note: tk1Note || group.topicDefense.tk1Note || null,
        ...(nextTk1Status === "PENDING_DEPT_HEAD"
          ? { tk1DeptHeadComment: null }
          : { tk1InstructorComment: null, tk1DeptHeadComment: null }),
      },
    });
    if (updatedTk1.count === 0) {
      if (uploadedNewFile && tk1FileUrl !== previousTk1Url && tk1FileUrl !== backupSignedUrl) {
        await deleteProtectedFile(tk1FileUrl);
      }
      return { error: "สถานะเอกสาร ทค.1 มีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
    }
  } else {
    try {
      await prisma.topicDefense.create({
        data: {
          groupId,
          status: "WAITING_TK1",
          tk1Status: nextTk1Status,
          tk1SubmittedAt: new Date(),
          tk1FileUrl,
          tk1FileName,
          tk1Note: tk1Note || null,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        if (uploadedNewFile) {
          await deleteProtectedFile(tk1FileUrl);
        }
        return { error: "สถานะเอกสาร ทค.1 มีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
      }
      throw err;
    }
  }

  if (
    previousTk1Url &&
    tk1FileUrl &&
    previousTk1Url !== tk1FileUrl &&
    previousTk1Url !== backupSignedUrl
  ) {
    await deleteProtectedFile(previousTk1Url);
  }

  // Instructors & Dept Head rely on live sidebar badges rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true, nextTk1Status };
}

export async function studentCancelTk1SubmissionAction(groupId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: true,
      topicDefense: true,
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ยกเลิกการส่งคำร้อง ทค.1" };
  }

  const defense = group.topicDefense;
  const currentStatus = defense?.tk1Status || "NOT_SUBMITTED";

  if (currentStatus === "PENDING_INSTRUCTOR") {
    const updated = await prisma.topicDefense.updateMany({
      where: { groupId, tk1Status: "PENDING_INSTRUCTOR" },
      data: {
        tk1Status: "NOT_SUBMITTED",
        tk1SubmittedAt: null,
      },
    });
    if (updated.count === 0) {
      return { error: "ไม่สามารถยกเลิกได้ เนื่องจากอาจารย์ประจำวิชาได้พิจารณาเอกสารไปแล้ว" };
    }
    revalidatePath("/", "layout");
    return { success: true, nextTk1Status: "NOT_SUBMITTED" };
  }

  if (currentStatus === "PENDING_DEPT_HEAD") {
    const updated = await prisma.topicDefense.updateMany({
      where: { groupId, tk1Status: "PENDING_DEPT_HEAD" },
      data: {
        tk1Status: "INSTRUCTOR_APPROVED",
        tk1SubmittedAt: null,
      },
    });
    if (updated.count === 0) {
      return { error: "ไม่สามารถยกเลิกได้ เนื่องจากหัวหน้าแผนกได้พิจารณาเอกสารไปแล้ว" };
    }
    revalidatePath("/", "layout");
    return { success: true, nextTk1Status: "INSTRUCTOR_APPROVED" };
  }

  return {
    error: "สามารถยกเลิกการส่งได้เฉพาะคำร้อง ทค.1 ที่อยู่ระหว่างรอตรวจสอบเท่านั้น",
  };
}

export async function instructorReviewTk1Action(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const decision = (formData.get("decision") as string)?.trim(); // "APPROVE" | "REQUEST_CHANGES"
  const comment = (formData.get("comment") as string)?.trim() || "";

  if (!groupId || !["APPROVE", "REQUEST_CHANGES"].includes(decision)) {
    return { error: "ข้อมูลการพิจารณา ทค.1 ไม่ถูกต้อง" };
  }

  const commentErr = validateTextLength(comment, MAX_COMMENT_LENGTH, "ความเห็นอาจารย์ประจำวิชา");
  if (commentErr) return { error: commentErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของระดับ/สาขานี้เท่านั้นที่มีสิทธิ์พิจารณา ทค.1" };
  }

  if (!isSuperAdmin(user) && group.topicDefense?.tk1Status !== "PENDING_INSTRUCTOR") {
    return { error: "คำร้อง ทค.1 นี้ไม่ได้อยู่ในคิวรออาจารย์ประจำวิชาพิจารณา" };
  }

  if (decision === "REQUEST_CHANGES" && !comment) {
    return { error: "กรุณาระบุเหตุผลหรือสิ่งที่ต้องแก้ไขก่อนส่งกลับให้นักศึกษา" };
  }

  const superAdmin = isSuperAdmin(user);

  if (decision === "APPROVE") {
    const approveData = {
      tk1Status: "INSTRUCTOR_APPROVED",
      tk1InstructorApprovedAt: new Date(),
      tk1InstructorApprovedById: user.id,
      tk1InstructorComment: comment || "ผ่านความเห็นชอบจากอาจารย์ประจำวิชา",
      status: "WAITING_TK1",
    };

    if (group.topicDefense) {
      const updated = await prisma.topicDefense.updateMany({
        where: {
          groupId,
          ...(superAdmin ? {} : { tk1Status: "PENDING_INSTRUCTOR" }),
        },
        data: approveData,
      });
      if (updated.count === 0) {
        return { error: "คำร้อง ทค.1 นี้ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" };
      }
    } else {
      await prisma.topicDefense.create({
        data: { groupId, ...approveData },
      });
    }

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "ทค.1 ผ่านอาจารย์ประจำวิชาแล้ว (2/3) ✓",
          message:
            "อาจารย์ประจำวิชาอนุมัติแบบ ทค.1 แล้ว กรุณาตรวจสอบไฟล์และกดส่งต่อให้หัวหน้าแผนกวิชาลงนามขั้นที่ 3/3",
          link: "/defense",
        })),
      });
    }
  } else {
    const changesData = {
      tk1Status: "CHANGES_REQUESTED_INSTRUCTOR",
      tk1InstructorComment: comment,
      status: "WAITING_TK1",
    };

    if (group.topicDefense) {
      const updated = await prisma.topicDefense.updateMany({
        where: {
          groupId,
          ...(superAdmin ? {} : { tk1Status: "PENDING_INSTRUCTOR" }),
        },
        data: changesData,
      });
      if (updated.count === 0) {
        return { error: "คำร้อง ทค.1 นี้ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" };
      }
    } else {
      await prisma.topicDefense.create({
        data: { groupId, ...changesData },
      });
    }

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "ทค.1 ถูกส่งกลับแก้ไขโดยอาจารย์ประจำวิชา ⚠️",
          message: `เหตุผล: ${comment} — โปรดปรับปรุงและยื่นขออนุมัติ ทค.1 ใหม่`,
          link: "/defense",
        })),
      });
    }
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function deptHeadReviewTk1Action(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  if (!isDepartmentHeadUser(user) && !isSuperAdmin(user)) {
    return { error: "เฉพาะหัวหน้าแผนกวิชาหรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลงนามขั้นตอนนี้" };
  }

  const groupId = (formData.get("groupId") as string)?.trim();
  const decision = (formData.get("decision") as string)?.trim(); // "APPROVE" | "REQUEST_CHANGES"
  const comment = (formData.get("comment") as string)?.trim() || "";

  if (!groupId || !["APPROVE", "REQUEST_CHANGES"].includes(decision)) {
    return { error: "ข้อมูลการลงนามไม่ถูกต้อง" };
  }

  const commentErr = validateTextLength(comment, MAX_COMMENT_LENGTH, "ความเห็นหัวหน้าแผนกวิชา");
  if (commentErr) return { error: commentErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group || !group.topicDefense) {
    return { error: "ไม่พบข้อมูลคำร้อง ทค.1 ของกลุ่มนี้" };
  }

  if (group.topicDefense.tk1Status !== "PENDING_DEPT_HEAD" && !isSuperAdmin(user)) {
    return { error: "คำร้องนี้ไม่ได้อยู่ในคิวรอหัวหน้าแผนกพิจารณา" };
  }

  if (decision === "REQUEST_CHANGES" && !comment) {
    return { error: "กรุณาระบุเหตุผลหรือจุดที่ต้องแก้ไขก่อนส่งกลับ" };
  }

  const superAdmin = isSuperAdmin(user);

  if (decision === "APPROVE") {
    const updated = await prisma.topicDefense.updateMany({
      where: {
        groupId,
        ...(superAdmin ? {} : { tk1Status: "PENDING_DEPT_HEAD" }),
      },
      data: {
        tk1Status: "APPROVED",
        tk1DeptHeadApprovedAt: new Date(),
        tk1DeptHeadApprovedById: user.id,
        tk1DeptHeadComment: comment || "อนุมัติหัวข้อโดยหัวหน้าแผนกวิชา",
        status: "WAITING_EXPERT",
      },
    });
    if (updated.count === 0) {
      return { error: "คำร้องนี้ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" };
    }

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "หัวหน้าแผนกอนุมัติ ทค.1 แล้ว! ปลดล็อกสิทธิ์สอบหัวข้อ 🎉",
          message:
            "ทค.1 ผ่านครบ 3 ท่านแล้ว! ขณะนี้สามารถเชิญอาจารย์ผู้เชี่ยวชาญและนัดสอบหัวข้อได้ทันที",
          link: "/defense",
        })),
      });
    }
  } else {
    const updated = await prisma.topicDefense.updateMany({
      where: {
        groupId,
        ...(superAdmin ? {} : { tk1Status: "PENDING_DEPT_HEAD" }),
      },
      data: {
        tk1Status: "CHANGES_REQUESTED_DEPT_HEAD",
        tk1DeptHeadComment: comment,
        status: "WAITING_TK1",
      },
    });
    if (updated.count === 0) {
      return { error: "คำร้องนี้ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" };
    }

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "ทค.1 ถูกส่งกลับแก้ไขโดยหัวหน้าแผนกวิชา ⚠️",
          message: `เหตุผล: ${comment} — โปรดปรับปรุงและยื่นขออนุมัติ ทค.1 ใหม่`,
          link: "/defense",
        })),
      });
    }
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentInviteExpertAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const expertId = (formData.get("expertId") as string)?.trim();
  const expertInviteDetails = (formData.get("expertInviteDetails") as string)?.trim() || "";

  if (!groupId || !expertId) {
    return { error: "กรุณาเลือกอาจารย์ผู้เชี่ยวชาญที่ต้องการเชิญ" };
  }

  const inviteErr = validateTextLength(expertInviteDetails, MAX_COMMENT_LENGTH, "ข้อความเชิญผู้เชี่ยวชาญ");
  if (inviteErr) return { error: inviteErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true, track: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!group.advisorId || !group.isLocked) {
    return { error: "ต้องมีอาจารย์ที่ปรึกษากดยอมรับก่อน จึงจะเชิญอาจารย์ผู้เชี่ยวชาญได้" };
  }
  if (group.topicDefense?.tk1Status !== "APPROVED") {
    return { error: "ต้องผ่านการอนุมัติ ทค.1 ครบ 3 ท่าน (ที่ปรึกษา → ประจำวิชา → หัวหน้าแผนก) ก่อนจึงจะเชิญผู้เชี่ยวชาญเพื่อนัดสอบได้" };
  }
  if (!canMutateDefenseScheduleOrExpert(group.topicDefense?.status) && !isSuperAdmin(user)) {
    return {
      error: "โครงงานอยู่ระหว่างการสอบหรือผ่านการพิจารณาแล้ว ไม่สามารถเชิญหรือเปลี่ยนอาจารย์ผู้เชี่ยวชาญได้",
    };
  }
  if (group.track && !group.track.isTopicDefenseOpen && !isSuperAdmin(user)) {
    return { error: "ขณะนี้อาจารย์ประจำวิชาปิดรับคำร้องการสอบนำเสนอหัวข้อของสาขานี้ชั่วคราว" };
  }

  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ดำเนินการ" };
  }

  if (expertId === group.advisorId) {
    return { error: "อาจารย์ผู้เชี่ยวชาญต้องไม่ใช่อาจารย์ที่ปรึกษาของกลุ่มตนเอง" };
  }

  const [expertUser, activeInstructorIds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: expertId },
      select: { id: true, role: true, isAdmin: true },
    }),
    getActiveTermInstructorIds(),
  ]);

  if (
    !expertUser ||
    expertUser.role === "STUDENT" ||
    expertUser.role === "INSTRUCTOR" ||
    expertUser.isAdmin ||
    activeInstructorIds.has(expertId)
  ) {
    return {
      error: "ไม่สามารถเชิญอาจารย์ประจำวิชา (ทั้งระดับ ปวช. และ ปวส.) หรือผู้ดูแลระบบ เป็นอาจารย์ผู้เชี่ยวชาญได้",
    };
  }

  const currentDefenseStatus = group.topicDefense.status;
  const txInvite = await prisma.$transaction(async (tx) => {
    const updated = await tx.topicDefense.updateMany({
      where: {
        groupId,
        ...(isSuperAdmin(user) ? {} : { status: currentDefenseStatus }),
      },
      data: {
        expertId,
        expertInviteDetails,
        expertStatus: "PENDING",
        status: "EXPERT_PENDING",
        expertRespondedAt: null,
        expertRejectReason: null,
        ...(currentDefenseStatus === "SCHEDULED"
          ? { scheduledDate: null, proposedDate: null, room: null }
          : {}),
      },
    });
    if (updated.count === 0) {
      return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
    }
    await tx.projectGroup.update({
      where: { id: groupId },
      data: { status: "TOPIC_DEFENSE_REQUESTED" },
    });
    return { success: true };
  });
  if ("error" in txInvite && txInvite.error) {
    return txInvite;
  }

  // Experts rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentCancelOrReinviteExpertAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.topicDefense?.tk1Status !== "APPROVED") {
    return { error: "ต้องผ่านการอนุมัติ ทค.1 ครบ 3 ท่านก่อน" };
  }
  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ดำเนินการ" };
  }

  const currentDefenseStatus = group.topicDefense?.status || "";
  if (
    ["IN_PROGRESS", "PASSED", "CONDITIONAL_PASSED"].includes(currentDefenseStatus) &&
    !isSuperAdmin(user)
  ) {
    return {
      error: "โครงงานอยู่ระหว่างการสอบหรือผ่านการพิจารณาแล้ว ไม่สามารถเปลี่ยนอาจารย์ผู้เชี่ยวชาญได้",
    };
  }

  const txCancelExpert = await prisma.$transaction(async (tx) => {
    const updated = await tx.topicDefense.updateMany({
      where: {
        groupId,
        ...(isSuperAdmin(user) ? {} : { status: currentDefenseStatus }),
      },
      data: {
        expertId: null,
        expertStatus: "NONE",
        status: "WAITING_EXPERT",
        expertInviteDetails: null,
        expertRejectReason: null,
        proposedDate: null,
        scheduledDate: null,
        instructorRequestDetails: null,
        expertExamComment: null,
      },
    });
    if (updated.count === 0) {
      return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
    }
    if (group.status === "TOPIC_DEFENSE_REQUESTED" || group.status === "TOPIC_DEFENSE_SCHEDULED") {
      await tx.projectGroup.update({
        where: { id: groupId },
        data: { status: "ADVISOR_ACCEPTED" },
      });
    }
    return { success: true };
  });
  if ("error" in txCancelExpert && txCancelExpert.error) {
    return txCancelExpert;
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function expertWithdrawDefenseAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const defenseId = (formData.get("defenseId") as string)?.trim();
  const groupIdRaw = (formData.get("groupId") as string)?.trim();
  const reason = (formData.get("reason") as string)?.trim() || "ติดภารกิจกะทันหัน";

  if (!defenseId && !groupIdRaw) {
    return { error: "ไม่พบรหัสข้อมูลการสอบที่ต้องการถอนตัว" };
  }

  const reasonErr = validateTextLength(reason, MAX_COMMENT_LENGTH, "เหตุผล");
  if (reasonErr) return { error: reasonErr };

  const defense = await prisma.topicDefense.findFirst({
    where: defenseId ? { id: defenseId } : { groupId: groupIdRaw },
    include: {
      group: {
        include: { members: { where: { status: "ACCEPTED" } } },
      },
    },
  });

  if (!defense) return { error: "ไม่พบข้อมูลการสอบ" };
  if (defense.expertId !== user.id && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์ยกเลิกการเป็นกรรมการผู้เชี่ยวชาญของกลุ่มนี้" };
  }

  if (
    ["IN_PROGRESS", "PASSED", "CONDITIONAL_PASSED"].includes(defense.status) &&
    !isSuperAdmin(user)
  ) {
    return { error: "การสอบกำลังดำเนินการหรือเสร็จสิ้นแล้ว ไม่สามารถถอนตัวได้" };
  }

  await prisma.$transaction([
    prisma.topicDefense.update({
      where: { id: defense.id },
      data: {
        expertId: null,
        expertStatus: "NONE",
        status: "WAITING_EXPERT",
        expertRespondedAt: new Date(),
        expertRejectReason: `${user.name} ขอยกเลิกการร่วมสอบ (${reason})`,
        proposedDate: null,
        scheduledDate: null,
        expertExamComment: null,
      },
    }),
    ...(defense.group.status === "TOPIC_DEFENSE_REQUESTED" ||
    defense.group.status === "TOPIC_DEFENSE_SCHEDULED"
      ? [
          prisma.projectGroup.update({
            where: { id: defense.groupId },
            data: { status: "ADVISOR_ACCEPTED" },
          }),
        ]
      : []),
  ]);

  if (defense.group.members.length > 0) {
    await prisma.notification.createMany({
      data: defense.group.members.map((m) => ({
        userId: m.userId,
        title: "อาจารย์ผู้เชี่ยวชาญขอยกเลิกการร่วมสอบ ⚠️",
        message: `${user.name} จำเป็นต้องยกเลิกการเป็นกรรมการสอบหัวข้อ (${reason}) กรุณาเลือกเชิญอาจารย์ผู้เชี่ยวชาญท่านใหม่ในระบบ`,
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function expertRespondDefenseInvitationAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const defenseId = (formData.get("defenseId") as string)?.trim();
  const responseType = (formData.get("response") as string)?.trim(); // "ACCEPT" | "REJECT"
  const reason = (formData.get("reason") as string)?.trim() || "";

  if (!defenseId) return { error: "ไม่พบข้อมูลการสอบ" };

  const reasonErr = validateTextLength(reason, MAX_COMMENT_LENGTH, "เหตุผล");
  if (reasonErr) return { error: reasonErr };

  const defense = await prisma.topicDefense.findUnique({
    where: { id: defenseId },
    include: { group: { include: { members: true } } },
  });

  if (!defense) return { error: "ไม่พบข้อมูลการสอบ" };
  if (defense.expertId !== user.id && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์ตอบรับคำเชิญนี้" };
  }
  if (responseType !== "ACCEPT" && responseType !== "REJECT") {
    return { error: "รูปแบบการตอบรับคำเชิญไม่ถูกต้อง" };
  }
  if (!canExpertRespondToInvitation(defense) && !isSuperAdmin(user)) {
    return { error: "คำเชิญนี้ถูกดำเนินการไปแล้ว หรือสถานะการสอบไม่อนุญาตให้เปลี่ยนคำตอบ" };
  }

  const isAccept = responseType === "ACCEPT";

  const updated = await prisma.topicDefense.updateMany({
    where: {
      id: defenseId,
      ...(isSuperAdmin(user)
        ? {}
        : {
            expertId: user.id,
            expertStatus: "PENDING",
            status: { notIn: ["IN_PROGRESS", "PASSED", "CONDITIONAL_PASSED"] },
          }),
    },
    data: {
      expertStatus: isAccept ? "ACCEPTED" : "REJECTED",
      expertRespondedAt: new Date(),
      expertRejectReason: isAccept ? null : reason || "ติดภารกิจอื่น",
      status: isAccept ? "EXPERT_ACCEPTED" : "WAITING_EXPERT",
    },
  });
  if (updated.count === 0) {
    return { error: "คำเชิญนี้ถูกดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" };
  }

  // Notify group members
  if (defense.group.members.length > 0) {
    await prisma.notification.createMany({
      data: defense.group.members.map((m) => ({
        userId: m.userId,
        title: isAccept
          ? "อาจารย์ผู้เชี่ยวชาญตอบรับคำเชิญแล้ว! 🎉"
          : "อาจารย์ผู้เชี่ยวชาญไม่สะดวกรับคำเชิญ ⚠️",
        message: isAccept
          ? `${user.name} ได้ตอบรับเป็นกรรมการผู้เชี่ยวชาญเรียบร้อยแล้ว กลุ่มของท่านสามารถยื่นขอนัดสอบต่ออาจารย์ประจำวิชาได้ทันที`
          : `${user.name} ไม่สะดวกรับเป็นกรรมการ (${reason || "ติดภารกิจ"}) โปรดเข้าไปเลือกเชิญอาจารย์ท่านอื่นในระบบ`,
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentRequestInstructorDefenseAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const proposedDateStr = (formData.get("proposedDate") as string)?.trim();
  const room = (formData.get("room") as string)?.trim() || "";
  const instructorRequestDetails = (formData.get("instructorRequestDetails") as string)?.trim() || "";
  const hasPresentationLink = formData.has("presentationLink");
  const parsedLink = normalizeHttpUrl(formData.get("presentationLink") as string | null);
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;

  if (parsedLink.error) {
    return { error: parsedLink.error };
  }

  if (!groupId || !proposedDateStr) {
    return { error: "กรุณาระบุวันและเวลาที่เสนอขอเข้าสอบ" };
  }

  const detailsErr = validateTextLength(
    instructorRequestDetails,
    MAX_COMMENT_LENGTH,
    "รายละเอียดเพิ่มเติมถึงอาจารย์ประจำวิชา"
  );
  if (detailsErr) return { error: detailsErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: true,
      track: true,
      topicDefense: { include: { expert: true } },
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ดำเนินการ" };
  }

  if (group.topicDefense?.tk1Status !== "APPROVED") {
    return { error: "ต้องผ่านการอนุมัติ ทค.1 ครบ 3 ท่านก่อน จึงจะยื่นขอนัดสอบได้" };
  }

  if (group.track && !group.track.isTopicDefenseOpen && !isSuperAdmin(user)) {
    return { error: "ขณะนี้อาจารย์ประจำวิชาปิดรับคำร้องการสอบนำเสนอหัวข้อของสาขานี้ชั่วคราว" };
  }

  if (group.topicDefense?.expertStatus !== "ACCEPTED") {
    return { error: "ต้องได้รับการตอบรับจากอาจารย์ผู้เชี่ยวชาญก่อน จึงจะยื่นขอสอบต่ออาจารย์ประจำวิชาได้" };
  }
  if (!canMutateDefenseScheduleOrExpert(group.topicDefense?.status) && !isSuperAdmin(user)) {
    return {
      error: "โครงงานอยู่ระหว่างการสอบหรือผ่านการพิจารณาแล้ว ไม่สามารถส่งคำร้องนัดสอบใหม่ได้",
    };
  }

  const proposedDate = parseBangkokDateTimeInput(proposedDateStr);
  if (!proposedDate) {
    return { error: "รูปแบบวันและเวลาสอบไม่ถูกต้อง" };
  }

  const proposedMs = proposedDate.getTime();
  if (proposedMs < Date.now() - 5 * 60 * 1000) {
    return { error: "ไม่สามารถเสนอวันและเวลาสอบที่เป็นอดีตได้ กรุณาเลือกวันและเวลาในอนาคต" };
  }

  const conflictError = await checkCommitteeScheduleConflict(group, proposedDate);
  if (conflictError) {
    return { error: conflictError };
  }

  const previousPresentationUrl = group.topicDefense.presentationUrl;
  let presentationUrl: string | null = null;
  if (file && file.size > 0) {
    const uploaded = await saveProtectedUpload({
      file,
      prefix: `defense_proposal_${groupId}`,
      allowPptx: true,
    });
    if ("error" in uploaded) {
      return { error: uploaded.error };
    }
    presentationUrl = uploaded.filePath;
  }

  const roomErr = validateTextLength(room, MAX_TITLE_LENGTH, "ห้องสอบหรือช่องทางนัดสอบ");
  if (roomErr) return { error: roomErr };

  const targetRoom = room || "ตามที่อาจารย์นัดหมาย";
  const currentDefenseStatus = group.topicDefense.status;

  const txScheduleReq = await prisma.$transaction(async (tx) => {
    const updated = await tx.topicDefense.updateMany({
      where: {
        groupId,
        ...(isSuperAdmin(user) ? {} : { status: currentDefenseStatus }),
      },
      data: {
        proposedDate,
        room: targetRoom,
        instructorRequestDetails,
        presentationUrl: presentationUrl || group.topicDefense?.presentationUrl || null,
        ...(hasPresentationLink ? { presentationLink: parsedLink.value } : {}),
        status: "INSTRUCTOR_REQUESTED",
        ...(currentDefenseStatus === "SCHEDULED" ? { scheduledDate: null } : {}),
      },
    });
    if (updated.count === 0) {
      return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
    }
    await tx.projectGroup.update({
      where: { id: groupId },
      data: { status: "TOPIC_DEFENSE_REQUESTED" },
    });
    return { success: true };
  });

  if ("error" in txScheduleReq && txScheduleReq.error) {
    if (presentationUrl) {
      await deleteProtectedFile(presentationUrl);
    }
    return txScheduleReq;
  }

  if (
    presentationUrl &&
    previousPresentationUrl &&
    presentationUrl !== previousPresentationUrl
  ) {
    await deleteProtectedFile(previousPresentationUrl);
  }

  // Track Instructors rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorApproveDefenseRequestAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group || !group.topicDefense) return { error: "ไม่พบข้อมูลคำร้องขอนัดสอบของกลุ่มนี้" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์อนุญาตให้สอบ" };
  }
  if (group.topicDefense.tk1Status !== "APPROVED") {
    return { error: "กลุ่มนี้ยังไม่ผ่านการอนุมัติ ทค.1 ครบ 3 ท่าน" };
  }
  if (group.topicDefense.status !== "INSTRUCTOR_REQUESTED" || !group.topicDefense.proposedDate) {
    return { error: "ยังไม่มีคำร้องขอวัน-เวลาสอบจากนักศึกษาที่รอการอนุญาต" };
  }

  const scheduledDate = group.topicDefense.proposedDate;
  const committeeIds = Array.from(
    new Set(
      [
        group.advisorId,
        group.topicDefense.expertId,
        group.track?.instructorId,
      ].filter((id): id is string => Boolean(id))
    )
  ).sort();

  const txResult = await prisma.$transaction(async (tx) => {
    // Lock committee rows in consistent ascending ID order to eliminate schedule race conditions & deadlocks
    if (committeeIds.length > 0) {
      await tx.$queryRaw`
        SELECT id FROM "User"
        WHERE id = ANY(${committeeIds}::text[])
        ORDER BY id ASC
        FOR UPDATE
      `;
    }

    const conflictError = await checkCommitteeScheduleConflict(group, scheduledDate, tx);
    if (conflictError) {
      return { error: conflictError };
    }

    const updated = await tx.topicDefense.updateMany({
      where: { groupId, status: "INSTRUCTOR_REQUESTED" },
      data: {
        status: "SCHEDULED",
        scheduledDate,
        examNote: null,
      },
    });
    if (updated.count === 0) {
      return { error: "คำร้องนี้ถูกดำเนินการไปแล้ว หรือสถานะมีการเปลี่ยนแปลง" };
    }

    await tx.projectGroup.update({
      where: { id: groupId },
      data: { status: "TOPIC_DEFENSE_SCHEDULED" },
    });

    return { success: true };
  });

  if ("error" in txResult && txResult.error) {
    return txResult;
  }

  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "อาจารย์ประจำวิชาอนุญาตให้สอบหัวข้อแล้ว 📅",
        message: `ตารางสอบกลุ่ม ${group.projectCode || ""} (${group.titleTh}) วันที่ ${scheduledDate.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })} สถานที่: ${group.topicDefense?.room || "ห้องสอบโครงงาน"}`,
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function defensePostponeOrRejectScheduleAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const reason = (formData.get("reason") as string)?.trim() || "";
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const reasonErr = validateTextLength(reason, MAX_COMMENT_LENGTH, "เหตุผลในการขอเลื่อนสอบ");
  if (reasonErr) return { error: reasonErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group || !group.topicDefense) return { error: "ไม่พบข้อมูลการสอบของกลุ่มนี้" };

  const currentStatus = group.topicDefense.status;
  if (!["INSTRUCTOR_REQUESTED", "SCHEDULED"].includes(currentStatus)) {
    return { error: "สามารถขอเลื่อนหรือเปลี่ยนเวลาสอบได้เฉพาะช่วงรออนุญาตหรือรอเริ่มสอบเท่านั้น" };
  }

  const isMember = group.members.some((m) => m.userId === user.id);
  const isAdvisor = group.advisorId === user.id;
  const isExpert =
    group.topicDefense.expertId === user.id && group.topicDefense.expertStatus === "ACCEPTED";
  const isTrackInst = isGroupInstructor(user, group) || isSuperAdmin(user);

  const isAuthorized =
    currentStatus === "INSTRUCTOR_REQUESTED"
      ? isTrackInst || isMember
      : isTrackInst || isAdvisor || isExpert || isMember;

  if (!isAuthorized) {
    return { error: "คุณไม่มีสิทธิ์ขอเลื่อนการสอบของกลุ่มนี้" };
  }

  if (!isMember && !reason) {
    return { error: "กรุณาระบุเหตุผลในการขอเลื่อน/เปลี่ยนวันสอบเพื่อให้นักศึกษาทราบ" };
  }

  const actorLabel = isTrackInst
    ? "อาจารย์ประจำวิชา"
    : isAdvisor
    ? "อาจารย์ที่ปรึกษา"
    : isExpert
    ? "อาจารย์ผู้เชี่ยวชาญ"
    : "นักศึกษา";

  const nextStatus =
    group.topicDefense.expertId && group.topicDefense.expertStatus === "ACCEPTED"
      ? "EXPERT_ACCEPTED"
      : "WAITING_EXPERT";

  const noteText = reason
    ? `${actorLabel}ขอเลื่อน/เปลี่ยนวันสอบ: ${reason}`
    : `${actorLabel}ขอเลื่อนวันสอบ — กรุณาเลือกวันและเวลาใหม่`;

  const txPostpone = await prisma.$transaction(async (tx) => {
    const updated = await tx.topicDefense.updateMany({
      where: {
        groupId,
        status: currentStatus,
      },
      data: {
        status: nextStatus,
        scheduledDate: null,
        proposedDate: null,
        examNote: noteText,
      },
    });
    if (updated.count === 0) {
      return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
    }
    await tx.projectGroup.update({
      where: { id: groupId },
      data: { status: "ADVISOR_ACCEPTED" },
    });
    return { success: true };
  });
  if ("error" in txPostpone && txPostpone.error) {
    return txPostpone;
  }

  if (!isMember && group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "ขอเลื่อน/เปลี่ยนกำหนดการสอบหัวข้อ 🔄",
        message: `${noteText} — สามารถเลือกวันและเวลาสอบใหม่ได้เลย (ไม่ต้องเชิญผู้เชี่ยวชาญใหม่)`,
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorStartDefenseExamAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group || !group.topicDefense) return { error: "ไม่พบข้อมูลการสอบของกลุ่มนี้" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์กดเริ่มสอบ" };
  }
  if (group.topicDefense.status !== "SCHEDULED") {
    return { error: "สามารถกดเริ่มสอบได้เฉพาะกลุ่มที่อนุญาตให้สอบแล้วเท่านั้น" };
  }

  const started = await prisma.topicDefense.updateMany({
    where: { groupId, status: "SCHEDULED" },
    data: { status: "IN_PROGRESS" },
  });
  if (started.count === 0) {
    return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
  }

  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "เริ่มการสอบนำเสนอหัวข้อแล้ว 🎙️",
        message:
          "อาจารย์ประจำวิชากดเริ่มสอบแล้ว ขณะนี้คณะกรรมการทั้ง 3 ท่านกำลังร่วมประเมินและบันทึกข้อเสนอแนะ",
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorRevertStartDefenseAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      track: true,
      topicDefense: true,
    },
  });

  if (!group || !group.topicDefense) return { error: "ไม่พบข้อมูลการสอบของกลุ่มนี้" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์ย้อนสถานะ" };
  }
  if (group.topicDefense.status !== "IN_PROGRESS") {
    return { error: "สามารถย้อนกลับไปรอสอบได้เฉพาะกลุ่มที่อยู่ในสถานะกำลังสอบเท่านั้น" };
  }

  const reverted = await prisma.topicDefense.updateMany({
    where: { groupId, status: "IN_PROGRESS" },
    data: { status: "SCHEDULED" },
  });
  if (reverted.count === 0) {
    return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function toggleTrackDefenseOpenAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const trackId = (formData.get("trackId") as string)?.trim();
  const defenseType = (formData.get("defenseType") as string)?.trim(); // "TOPIC" | "FINAL"
  const isOpen = formData.get("isOpen") === "true";

  if (!trackId || !["TOPIC", "FINAL"].includes(defenseType)) {
    return { error: "ข้อมูลสาขาหรือประเภทการสอบไม่ถูกต้อง" };
  }

  const track = await prisma.courseTrack.findUnique({
    where: { id: trackId },
  });

  if (!track) return { error: "ไม่พบข้อมูลสาขาวิชา" };
  if (track.instructorId !== user.id && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่สามารถเปิด–ปิดระบบการสอบได้" };
  }

  await prisma.courseTrack.update({
    where: { id: trackId },
    data:
      defenseType === "TOPIC"
        ? { isTopicDefenseOpen: isOpen }
        : { isFinalDefenseOpen: isOpen },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function saveCommitteeDefenseCommentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const comment = (formData.get("comment") as string)?.trim() || "";
  const roleSlot = (formData.get("roleSlot") as string)?.trim() || "";
  const hasCondition = formData.get("hasCondition") === "true";
  const conditionDetail = (formData.get("conditionDetail") as string)?.trim() || "";

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!comment && !hasCondition) {
    return { error: "กรุณาระบุความเห็นหรือเงื่อนไขที่ต้องแก้ไขอย่างน้อย 1 รายการก่อนส่ง" };
  }
  if (hasCondition && !conditionDetail) {
    return { error: "กรุณาระบุรายละเอียดเงื่อนไขที่ต้องแก้ไขในส่วนของท่าน" };
  }
  const commentErr = validateTextLength(comment, MAX_COMMENT_LENGTH, "ความเห็นกรรมการ");
  if (commentErr) return { error: commentErr };
  const conditionErr = validateTextLength(
    conditionDetail,
    MAX_COMMENT_LENGTH,
    "รายละเอียดเงื่อนไขที่ต้องแก้ไข"
  );
  if (conditionErr) return { error: conditionErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { track: true, topicDefense: true },
  });

  if (!group || !group.topicDefense) {
    return { error: "ไม่พบข้อมูลการสอบของกลุ่มนี้" };
  }

  const defStatus = group.topicDefense.status || "";
  if (defStatus !== "IN_PROGRESS") {
    if (["CONDITIONAL_PASSED", "REVISION_REQUIRED", "PASSED"].includes(defStatus)) {
      return { error: "ผลการสอบถูกตัดสินแล้ว ไม่สามารถแก้ไขความเห็นกรรมการย้อนหลังได้" };
    }
    return {
      error: "สามารถบันทึกความเห็นกรรมการได้หลังจากอาจารย์ประจำวิชากดเริ่มสอบแล้วเท่านั้น",
    };
  }

  const isAdvisor = group.advisorId === user.id;
  const isExpert =
    group.topicDefense.expertId === user.id && group.topicDefense.expertStatus !== "REJECTED";
  const isTrackInst = isGroupInstructor(user, group) || isSuperAdmin(user);

  let targetRole: "ADVISOR" | "EXPERT" | "INSTRUCTOR" | null = null;
  let reviewerId: string | null = null;
  let legacyUpdate: Record<string, string | null> | null = null;

  if ((roleSlot === "ADVISOR" && (isAdvisor || isSuperAdmin(user))) || (!roleSlot && isAdvisor)) {
    targetRole = "ADVISOR";
    reviewerId = group.advisorId || user.id;
    legacyUpdate = { advisorExamComment: comment || null };
  } else if (
    (roleSlot === "EXPERT" && (isExpert || isSuperAdmin(user))) ||
    (!roleSlot && isExpert)
  ) {
    targetRole = "EXPERT";
    reviewerId = group.topicDefense.expertId || user.id;
    legacyUpdate = { expertExamComment: comment || null };
  } else if (
    (roleSlot === "INSTRUCTOR" && isTrackInst) ||
    (!roleSlot && isTrackInst)
  ) {
    targetRole = "INSTRUCTOR";
    reviewerId = group.track?.instructorId || user.id;
    legacyUpdate = { instructorExamComment: comment || null };
  }

  if (!targetRole || !legacyUpdate) {
    return { error: "เฉพาะคณะกรรมการสอบของกลุ่มนี้เท่านั้นที่สามารถบันทึกความเห็นได้" };
  }

  const [savedReview] = await prisma.$transaction([
    prisma.defenseCommitteeReview.upsert({
      where: {
        defenseId_role: {
          defenseId: group.topicDefense.id,
          role: targetRole,
        },
      },
      create: {
        defenseId: group.topicDefense.id,
        reviewerId,
        role: targetRole,
        comment: comment || null,
        hasCondition,
        conditionDetail: hasCondition ? conditionDetail : null,
      },
      update: {
        reviewerId,
        comment: comment || null,
        hasCondition,
        conditionDetail: hasCondition ? conditionDetail : null,
      },
    }),
    prisma.topicDefense.update({
      where: { groupId },
      data: legacyUpdate,
    }),
  ]);

  revalidatePath("/", "layout");
  revalidatePath(`/defense/room/${groupId}`);
  return { success: true, updatedAt: savedReview.updatedAt.toISOString() };
}

export async function instructorApproveWithoutDefenseAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const examNote = (formData.get("examNote") as string)?.trim() || "";

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const examNoteErr = validateTextLength(examNote, MAX_COMMENT_LENGTH, "หมายเหตุผลการพิจารณา");
  if (examNoteErr) return { error: examNoteErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: { where: { status: "ACCEPTED" } },
      track: true,
      topicDefense: true,
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์อนุมัติผ่านหัวข้อ" };
  }
  if (group.topicDefense?.tk1Status !== "APPROVED" && !isSuperAdmin(user)) {
    return { error: "ต้องผ่านการอนุมัติแบบ ทค.1 ครบ 3 ลำดับขั้นก่อน จึงจะอนุมัติผ่านหัวข้อได้" };
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const upserted = await tx.topicDefense.upsert({
      where: { groupId },
      create: {
        groupId,
        tk1Status: "APPROVED",
        status: "PASSED",
        examNote: examNote || "อนุมัติผ่านหัวข้อโครงงานโดยไม่ต้องจัดสอบนำเสนอ",
        conditionCleared: true,
        examinedAt: now,
      },
      update: {
        status: "PASSED",
        examNote: examNote || "อนุมัติผ่านหัวข้อโครงงานโดยไม่ต้องจัดสอบนำเสนอ",
        conditionNote: null,
        conditionCleared: true,
        requireAdvisorClearance: false,
        advisorClearedAt: null,
        requireExpertClearance: false,
        expertClearedAt: null,
        requireInstructorClearance: false,
        instructorClearedAt: null,
        examinedAt: now,
      },
    });
    await tx.defenseCommitteeReview.updateMany({
      where: { defenseId: upserted.id },
      data: { hasCondition: false, clearedAt: null },
    });
    await tx.projectGroup.update({
      where: { id: groupId },
      data: { status: "TOPIC_DEFENSE_PASSED" },
    });
  });

  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "อนุมัติผ่านหัวข้อโครงงานเรียบร้อยแล้ว 🎉",
        message:
          "อาจารย์ประจำวิชาได้อนุมัติผ่านหัวข้อโครงงานเรียบร้อยแล้ว ระบบปลดล็อกให้เริ่มส่งรายงานบทที่ 1 และ ทค.2 ได้ทันที",
        link: "/chapters/CH1",
      })),
    });
  }

  revalidatePath("/", "layout");
  revalidatePath(`/defense/room/${groupId}`);
  return { success: true };
}

export async function instructorRecordTopicDefenseAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const status = (formData.get("status") as string)?.trim(); // "PASSED" | "CONDITIONAL_PASSED" | "REVISION_REQUIRED"
  const examNote = (formData.get("examNote") as string)?.trim() || "";
  const requireAdvisor = formData.get("requireAdvisor") === "true";
  const requireExpert = formData.get("requireExpert") === "true";
  const requireInstructor = formData.get("requireInstructor") === "true";
  const advisorConditionDetail =
    (formData.get("advisorConditionDetail") as string)?.trim() || "";
  const expertConditionDetail =
    (formData.get("expertConditionDetail") as string)?.trim() || "";
  const instructorConditionDetail =
    (formData.get("instructorConditionDetail") as string)?.trim() || "";
  const legacyConditionNote = (formData.get("conditionNote") as string)?.trim() || "";

  if (!groupId || !["PASSED", "CONDITIONAL_PASSED", "REVISION_REQUIRED"].includes(status)) {
    return { error: "ข้อมูลผลการสอบไม่ถูกต้อง" };
  }

  for (const [val, label] of [
    [examNote, "ข้อเสนอแนะภาพรวม"],
    [advisorConditionDetail, "เงื่อนไขอาจารย์ที่ปรึกษา"],
    [expertConditionDetail, "เงื่อนไขกรรมการผู้เชี่ยวชาญ"],
    [instructorConditionDetail, "เงื่อนไขอาจารย์ประจำวิชา"],
  ] as const) {
    const err = validateTextLength(val, MAX_COMMENT_LENGTH, label);
    if (err) return { error: err };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: { where: { status: "ACCEPTED" } }, track: true, topicDefense: true },
  });

  if (!group) {
    return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  }
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของระดับ/สาขานี้เท่านั้นที่มีสิทธิ์บันทึกผลการสอบ" };
  }

  const currentDefenseStatus = group.topicDefense?.status || "";
  if (
    !["IN_PROGRESS", "CONDITIONAL_PASSED"].includes(currentDefenseStatus) &&
    !isSuperAdmin(user)
  ) {
    return { error: "กรุณากดปุ่ม 'เริ่มสอบ' ก่อนบันทึกผลการสอบนำเสนอหัวข้อ" };
  }

  const isPassed = status === "PASSED";
  const isConditional = status === "CONDITIONAL_PASSED";
  const isRetryNeeded = status === "REVISION_REQUIRED";

  if (isConditional) {
    if (!requireAdvisor && !requireExpert && !requireInstructor) {
      return {
        error: "กรุณาติ๊กเลือกอาจารย์อย่างน้อย 1 ท่านที่ต้องตรวจรับรองงานแก้ไขตามเงื่อนไข",
      };
    }
    if (requireExpert && !group.topicDefense?.expertId) {
      return {
        error: "กลุ่มนี้ยังไม่ได้ระบุอาจารย์ผู้เชี่ยวชาญ จึงไม่สามารถเลือกให้ผู้เชี่ยวชาญตรวจงานแก้ได้",
      };
    }
    if (requireAdvisor && !advisorConditionDetail && !legacyConditionNote) {
      return { error: "กรุณาระบุรายละเอียดเงื่อนไขสำหรับอาจารย์ที่ปรึกษา" };
    }
    if (requireExpert && !expertConditionDetail && !legacyConditionNote) {
      return { error: "กรุณาระบุรายละเอียดเงื่อนไขสำหรับกรรมการผู้เชี่ยวชาญ" };
    }
    if (requireInstructor && !instructorConditionDetail && !legacyConditionNote) {
      return { error: "กรุณาระบุรายละเอียดเงื่อนไขสำหรับอาจารย์ประจำวิชา" };
    }
  }

  const finalAdvisorDetail = isConditional && requireAdvisor
    ? advisorConditionDetail || legacyConditionNote
    : null;
  const finalExpertDetail = isConditional && requireExpert
    ? expertConditionDetail || legacyConditionNote
    : null;
  const finalInstructorDetail = isConditional && requireInstructor
    ? instructorConditionDetail || legacyConditionNote
    : null;

  const combinedConditionParts: string[] = [];
  if (finalAdvisorDetail) combinedConditionParts.push(`ที่ปรึกษา: ${finalAdvisorDetail}`);
  if (finalExpertDetail) combinedConditionParts.push(`ผู้เชี่ยวชาญ: ${finalExpertDetail}`);
  if (finalInstructorDetail) combinedConditionParts.push(`ประจำวิชา: ${finalInstructorDetail}`);
  const combinedConditionNote = combinedConditionParts.join(" | ");

  const defaultNote = isPassed
    ? "อนุมัติผ่านการสอบหัวข้อเรียบร้อย"
    : isConditional
    ? "ผ่านการสอบหัวข้อแบบมีเงื่อนไข"
    : "ไม่ผ่านการสอบหัวข้อ — เปิดสิทธิ์ให้นักศึกษาเชิญผู้เชี่ยวชาญและนัดสอบแก้ตัวใหม่";

  const txGrade = await prisma.$transaction(async (tx) => {
    let upsertedDefense: { id: string; expertId: string | null };
    if (group.topicDefense) {
      const updated = await tx.topicDefense.updateMany({
        where: {
          groupId,
          ...(isSuperAdmin(user) ? {} : { status: currentDefenseStatus }),
        },
        data: {
          status,
          examNote: examNote || defaultNote,
          conditionNote: isConditional ? combinedConditionNote || examNote : null,
          conditionCleared: isPassed,
          requireAdvisorClearance: isConditional ? requireAdvisor : false,
          advisorClearedAt: null,
          requireExpertClearance: isConditional ? requireExpert : false,
          expertClearedAt: null,
          requireInstructorClearance: isConditional ? requireInstructor : false,
          instructorClearedAt: null,
          examinedAt: new Date(),
          ...(isRetryNeeded
            ? {
                attemptNumber: { increment: 1 },
                scheduledDate: null,
                proposedDate: null,
              }
            : {}),
        },
      });
      if (updated.count === 0) {
        return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
      }
      upsertedDefense = await tx.topicDefense.findUniqueOrThrow({
        where: { groupId },
        select: { id: true, expertId: true },
      });
    } else {
      upsertedDefense = await tx.topicDefense.create({
        data: {
          groupId,
          tk1Status: "APPROVED",
          status,
          examNote: examNote || defaultNote,
          conditionNote: isConditional ? combinedConditionNote || examNote : null,
          conditionCleared: isPassed,
          requireAdvisorClearance: isConditional ? requireAdvisor : false,
          advisorClearedAt: null,
          requireExpertClearance: isConditional ? requireExpert : false,
          expertClearedAt: null,
          requireInstructorClearance: isConditional ? requireInstructor : false,
          instructorClearedAt: null,
          examinedAt: new Date(),
        },
        select: { id: true, expertId: true },
      });
    }

    const roleEntries: Array<{
      role: "ADVISOR" | "EXPERT" | "INSTRUCTOR";
      reviewerId: string | null;
      req: boolean;
      detail: string | null;
    }> = [
      {
        role: "ADVISOR",
        reviewerId: group.advisorId || null,
        req: isConditional && requireAdvisor,
        detail: finalAdvisorDetail,
      },
      {
        role: "EXPERT",
        reviewerId: upsertedDefense.expertId || null,
        req: isConditional && requireExpert,
        detail: finalExpertDetail,
      },
      {
        role: "INSTRUCTOR",
        reviewerId: group.track?.instructorId || user.id,
        req: isConditional && requireInstructor,
        detail: finalInstructorDetail,
      },
    ];

    for (const entry of roleEntries) {
      await tx.defenseCommitteeReview.upsert({
        where: {
          defenseId_role: {
            defenseId: upsertedDefense.id,
            role: entry.role,
          },
        },
        create: {
          defenseId: upsertedDefense.id,
          reviewerId: entry.reviewerId,
          role: entry.role,
          hasCondition: entry.req,
          conditionDetail: entry.detail,
          clearedAt: null,
        },
        update: {
          ...(entry.reviewerId ? { reviewerId: entry.reviewerId } : {}),
          hasCondition: entry.req,
          conditionDetail: entry.detail,
          clearedAt: null,
        },
      });
    }

    await tx.projectGroup.update({
      where: { id: groupId },
      data: {
        status: isPassed
          ? "TOPIC_DEFENSE_PASSED"
          : isConditional
          ? "TOPIC_DEFENSE_SCHEDULED"
          : "TOPIC_DEFENSE_REVISION",
      },
    });
    return { success: true };
  });

  if ("error" in txGrade && txGrade.error) {
    return txGrade;
  }

  const requiredLabels: string[] = [];
  if (requireAdvisor) requiredLabels.push("อาจารย์ที่ปรึกษา");
  if (requireExpert) requiredLabels.push("กรรมการผู้เชี่ยวชาญ");
  if (requireInstructor) requiredLabels.push("อาจารย์ประจำวิชา");

  // Notify members
  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: isPassed
          ? "ผ่านการสอบนำเสนอหัวข้อแล้ว 🎉"
          : isConditional
          ? "ผลสอบหัวข้อ: ผ่านแบบมีเงื่อนไข ⚠️"
          : "ผลสอบหัวข้อ: ไม่ผ่าน / นัดสอบแก้ตัวใหม่ 🔄",
        message: isPassed
          ? "อาจารย์ประจำวิชาได้อนุมัติผ่านการสอบหัวข้อเรียบร้อยแล้ว ระบบปลดล็อกให้ส่งบทที่ 1 และ ทค.2 ได้ทันที"
          : isConditional
          ? `ผ่านการสอบหัวข้อแบบมีเงื่อนไข โปรดส่งเอกสารฉบับแก้ไขให้ [${requiredLabels.join(", ")}] ตรวจรับรอง`
          : `(${examNote || defaultNote}) ระบบเปิดให้นักศึกษาเชิญอาจารย์ผู้เชี่ยวชาญและยื่นขอนัดสอบรอบใหม่ได้แล้ว`,
        link: isPassed ? "/chapters/CH1" : "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  revalidatePath(`/defense/room/${groupId}`);
  return { success: true };
}

export async function studentSubmitDefenseConditionAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;
  const note = (formData.get("note") as string)?.trim() || "";
  const hasConditionLink = formData.has("conditionLink");
  const parsedLink = normalizeHttpUrl(formData.get("conditionLink") as string | null);

  if (parsedLink.error) {
    return { error: parsedLink.error };
  }

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const noteErr = validateTextLength(note, MAX_COMMENT_LENGTH, "หมายเหตุการแก้ไข");
  if (noteErr) return { error: noteErr };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true, advisor: true },
  });

  if (!group || !group.topicDefense) return { error: "ไม่พบข้อมูลกลุ่ม" };
  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ส่งงาน" };
  }
  if (!canSubmitDefenseCondition(group.topicDefense.status) && !isSuperAdmin(user)) {
    return {
      error: "สามารถส่งหลักฐานแก้ไขตามเงื่อนไขได้เฉพาะกลุ่มที่อยู่ในสถานะผ่านแบบมีเงื่อนไขเท่านั้น",
    };
  }

  const previousConditionFile = group.topicDefense.conditionFile;
  let conditionFile = "";
  if (file && file.size > 0) {
    const uploaded = await saveProtectedUpload({
      file,
      prefix: `defense_cond_${groupId}`,
      allowPptx: false,
    });
    if ("error" in uploaded) {
      return { error: uploaded.error };
    }
    conditionFile = uploaded.filePath;
  }

  const finalConditionFile = conditionFile || group.topicDefense.conditionFile;
  const finalConditionLink = hasConditionLink
    ? parsedLink.value
    : group.topicDefense.conditionLink;

  if (!finalConditionFile && !finalConditionLink) {
    return { error: "กรุณาแนบไฟล์เอกสารฉบับแก้ไขหรือระบุลิงก์ผลงานอย่างน้อย 1 อย่าง" };
  }

  const updatedCondition = await prisma.topicDefense.updateMany({
    where: {
      groupId,
      ...(isSuperAdmin(user) ? {} : { status: "CONDITIONAL_PASSED" }),
    },
    data: {
      conditionFile: finalConditionFile,
      conditionLink: finalConditionLink,
      examNote: note ? `หมายเหตุการแก้ไข: ${note}` : group.topicDefense.examNote,
    },
  });
  if (updatedCondition.count === 0) {
    if (conditionFile) {
      await deleteProtectedFile(conditionFile);
    }
    return { error: "สถานะการสอบมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชหน้าจอ" };
  }

  if (
    conditionFile &&
    previousConditionFile &&
    conditionFile !== previousConditionFile
  ) {
    await deleteProtectedFile(previousConditionFile);
  }

  // Committee reviewers rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function committeeClearDefenseConditionAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const txResult = await prisma.$transaction(async (tx) => {
    // Lock TopicDefense row to prevent concurrent Lost Updates across committee members
    await tx.$queryRaw`
      SELECT id FROM "TopicDefense"
      WHERE "groupId" = ${groupId}
      FOR UPDATE
    `;

    const group = await tx.projectGroup.findUnique({
      where: { id: groupId },
      include: {
        members: { where: { status: "ACCEPTED" } },
        topicDefense: true,
        track: true,
      },
    });

    if (!group || !group.topicDefense) {
      return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
    }

    const def = group.topicDefense;
    if (def.status !== "CONDITIONAL_PASSED") {
      return { error: "กลุ่มนี้ไม่ได้อยู่ในสถานะรอตรวจรับรองเงื่อนไขการสอบ" };
    }

    const isAdvisor = group.advisorId === user.id;
    const isExpert = def.expertId === user.id && def.expertStatus === "ACCEPTED";
    const isTrackInst = isGroupInstructor(user, group) || isSuperAdmin(user);

    // Fallback for legacy conditional rows created before per-member flags existed
    const hasAnyFlag =
      def.requireAdvisorClearance ||
      def.requireExpertClearance ||
      def.requireInstructorClearance;
    const reqAdvisor = hasAnyFlag ? def.requireAdvisorClearance : true;
    const reqExpert = def.requireExpertClearance;
    const reqInstructor = def.requireInstructorClearance;

    const now = new Date();
    let nextAdvisorClearedAt = def.advisorClearedAt;
    let nextExpertClearedAt = def.expertClearedAt;
    let nextInstructorClearedAt = def.instructorClearedAt;

    const clearedRoles: Array<"ADVISOR" | "EXPERT" | "INSTRUCTOR"> = [];
    if (isAdvisor && reqAdvisor) {
      nextAdvisorClearedAt = now;
      clearedRoles.push("ADVISOR");
    }
    if (isExpert && reqExpert) {
      nextExpertClearedAt = now;
      clearedRoles.push("EXPERT");
    }
    if (isTrackInst && reqInstructor) {
      nextInstructorClearedAt = now;
      clearedRoles.push("INSTRUCTOR");
    }
    if (clearedRoles.length === 0) {
      return { error: "ท่านไม่ได้ถูกกำหนดให้เป็นผู้ตรวจรับรองเงื่อนไขของกลุ่มนี้" };
    }

    const advisorDone = !reqAdvisor || Boolean(nextAdvisorClearedAt);
    const expertDone = !reqExpert || Boolean(nextExpertClearedAt);
    const instructorDone = !reqInstructor || Boolean(nextInstructorClearedAt);
    const allCleared = advisorDone && expertDone && instructorDone;

    await tx.defenseCommitteeReview.updateMany({
      where: {
        defenseId: def.id,
        role: { in: clearedRoles },
      },
      data: { clearedAt: now },
    });

    await tx.topicDefense.update({
      where: { groupId },
      data: {
        requireAdvisorClearance: reqAdvisor,
        advisorClearedAt: nextAdvisorClearedAt,
        expertClearedAt: nextExpertClearedAt,
        instructorClearedAt: nextInstructorClearedAt,
        ...(allCleared
          ? {
              status: "PASSED",
              conditionCleared: true,
              conditionApprovedAt: now,
            }
          : {}),
      },
    });

    if (allCleared) {
      await tx.projectGroup.update({
        where: { id: groupId },
        data: { status: "TOPIC_DEFENSE_PASSED" },
      });
    }

    return {
      success: true,
      allCleared,
      members: group.members,
    };
  });

  if ("error" in txResult && txResult.error) return txResult;

  if (txResult.members && txResult.members.length > 0) {
    await prisma.notification.createMany({
      data: txResult.members.map((m) => ({
        userId: m.userId,
        title: txResult.allCleared
          ? "ผ่านการสอบหัวข้อสมบูรณ์เรียบร้อยแล้ว 🎉"
          : "กรรมการรับรองงานแก้ตามเงื่อนไขแล้ว 1 ส่วน ✓",
        message: txResult.allCleared
          ? "คณะกรรมการได้รับรองเอกสารฉบับปรับปรุงครบทุกท่านแล้ว ระบบปลดล็อกให้ส่งบทที่ 1 และ ทค.2 ได้ทันที"
          : `${user.name} ได้รับรองเอกสารฉบับแก้ไขตามเงื่อนไขแล้ว (รอการรับรองจากกรรมการท่านที่เหลือ)`,
        link: txResult.allCleared ? "/chapters/CH1" : "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  revalidatePath(`/defense/room/${groupId}`);
  return { success: true };
}


