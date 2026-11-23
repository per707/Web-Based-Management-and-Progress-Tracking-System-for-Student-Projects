"use server";

// Group formation and Topic Defense server actions

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { getActiveTermInstructorIds, resolveTrackForStudent } from "@/lib/academic";
import { isSuperAdmin, isDepartmentHeadUser, isGroupInstructor } from "@/lib/permissions";
import { saveProtectedUpload } from "@/lib/fileStorage";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin, SUBMISSIONS_BUCKET, isLocalStorageDriver } from "@/lib/supabase";
import fs from "node:fs/promises";
import path from "node:path";

const ENGLISH_TITLE_REGEX = /^(?=.*[A-Za-z])[A-Za-z0-9\s.,:;'"+()\-_/&@#%?!]+$/;

export async function createProjectGroupAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const titleTh = (formData.get("titleTh") as string)?.trim();
  const titleEn = (formData.get("titleEn") as string)?.trim();

  if (!titleTh || !titleEn) {
    return { error: "กรุณาระบุชื่อโครงงานให้ครบทั้งภาษาไทยและภาษาอังกฤษ" };
  }

  if (!ENGLISH_TITLE_REGEX.test(titleEn)) {
    return {
      error:
        "ชื่อโครงงานภาษาอังกฤษต้องระบุเป็นตัวอักษรภาษาอังกฤษเท่านั้น (สามารถใช้ตัวเลขและเครื่องหมายวรรคตอนทั่วไปได้ ห้ามใช้ภาษาไทยหรือภาษาอื่น)",
    };
  }

  // Check if student is already in an accepted group
  const existingMembership = await prisma.groupMember.findFirst({
    where: { userId: user.id, status: "ACCEPTED" },
  });
  if (existingMembership) {
    return { error: "คุณมีกลุ่มโครงงานอยู่แล้ว ไม่สามารถสร้างกลุ่มซ้ำได้" };
  }

  // Automatically inherit term & track from the group creator (LEADER)
  const { term: activeTerm, track: resolvedTrack } = await resolveTrackForStudent({
    programLevel: user.programLevel,
    majorCode: user.majorCode,
  });
  const year = activeTerm?.academicYear || "2569";
  const prefix = `PRJ-${year}-`;

  const groupCount = await prisma.projectGroup.count();
  let nextNum = groupCount + 1;
  const latestGroup = await prisma.projectGroup.findFirst({
    where: { projectCode: { startsWith: prefix } },
    orderBy: { projectCode: "desc" },
    select: { projectCode: true },
  });
  if (latestGroup?.projectCode) {
    const match = latestGroup.projectCode.match(new RegExp(`PRJ-${year}-(\\d+)`));
    if (match) {
      nextNum = Math.max(nextNum, parseInt(match[1], 10) + 1);
    }
  }
  const projectCode = `${prefix}${String(nextNum).padStart(3, "0")}`;

  await prisma.projectGroup.create({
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
  await prisma.groupMember.deleteMany({
    where: { userId: user.id, status: "PENDING" },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function updateProjectGroupAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const titleTh = (formData.get("titleTh") as string)?.trim();
  const titleEn = (formData.get("titleEn") as string)?.trim();

  if (!groupId || !titleTh || !titleEn) {
    return { error: "กรุณาระบุชื่อโครงงานให้ครบทั้งภาษาไทยและภาษาอังกฤษ" };
  }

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
  const user = await getCurrentUser();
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
  const user = await getCurrentUser();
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
  if (!isLeader && user.role !== "ADMIN") {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่มีสิทธิ์ลบสมาชิก" };
  }

  if (targetUserId === user.id) {
    return { error: "หัวหน้ากลุ่มไม่สามารถลบตัวเองได้ (กรุณาใช้ปุ่มออกจากกลุ่มหรือยุบกลุ่ม)" };
  }

  const targetMembership = group.members.find((m) => m.userId === targetUserId);
  if (targetMembership) {
    await prisma.groupMember.delete({
      where: { id: targetMembership.id },
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function cancelInvitationAction(membershipId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const membership = await prisma.groupMember.findUnique({
    where: { id: membershipId },
    include: { group: { include: { members: true } } },
  });

  if (!membership || membership.status !== "PENDING") {
    return { error: "ไม่พบคำเชิญที่รอดำเนินการ" };
  }

  const isLeader = membership.group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER"
  );
  if (!isLeader && user.role !== "ADMIN") {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่สามารถยกเลิกคำเชิญได้" };
  }

  await prisma.groupMember.delete({
    where: { id: membershipId },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function disbandProjectGroupAction(groupId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, submissions: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  if (group.isLocked) {
    return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว ไม่สามารถยุบกลุ่มได้" };
  }

  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && user.role !== "ADMIN") {
    return { error: "เฉพาะหัวหน้ากลุ่มเท่านั้นที่มีสิทธิ์ยุบกลุ่มโครงงาน" };
  }

  // Clean up any uploaded physical files from configured storage before deleting group
  for (const sub of group.submissions) {
    if (sub.filePath) {
      const fileName = path.basename(sub.filePath);
      if (!isLocalStorageDriver()) {
        try {
          await supabaseAdmin.storage.from(SUBMISSIONS_BUCKET).remove([fileName]);
        } catch (err) {
          console.warn("Could not remove file from Supabase Storage during group disband:", err);
        }
      }
      const filePath = path.join(process.cwd(), "uploads", fileName);
      const legacyPath = path.join(process.cwd(), "public", "uploads", fileName);
      try { await fs.unlink(filePath); } catch {}
      try { await fs.unlink(legacyPath); } catch {}
    }
  }

  await prisma.projectGroup.delete({
    where: { id: groupId },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function inviteMemberAction(groupId: string, studentCode: string) {
  const user = await getCurrentUser();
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
  });

  if (!targetStudent) {
    return { error: `ไม่พบนักศึกษารหัส ${studentCode}` };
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

  await prisma.groupMember.create({
    data: {
      groupId,
      userId: targetStudent.id,
      roleInGroup: "MEMBER",
      status: "PENDING", // Requires acceptance
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function respondInvitationAction(membershipId: string, accept: boolean) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const txResult = await prisma.$transaction(async (tx) => {
    const membership = await tx.groupMember.findUnique({
      where: { id: membershipId },
      include: { group: { include: { track: true } } },
    });

    if (!membership || membership.userId !== user.id) {
      return { error: "ไม่พบคำเชิญหรือคุณไม่มีสิทธิ์ตอบรับคำเชิญนี้" };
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

      // Enforce same program level (cross-major within same level is allowed)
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
      await tx.groupMember.delete({
        where: { id: membershipId },
      });
    }

    return { success: true };
  });

  if (txResult.error) return txResult;

  revalidatePath("/", "layout");
  return { success: true };
}

export async function requestAdvisorAction(groupId: string, advisorId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const [group, advisorUser, activeInstructorIds] = await Promise.all([
    prisma.projectGroup.findUnique({
      where: { id: groupId },
      include: { members: { include: { user: true } } },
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

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: {
      advisorId,
      status: "PENDING_ADVISOR",
    },
  });

  // Advisors rely on live sidebar badge (/advisor/requests) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function cancelAdvisorRequestAction(groupId: string) {
  const user = await getCurrentUser();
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
  if (!isLeader && user.role !== "ADMIN") {
    return { error: "เฉพาะหัวหน้าโครงงานเท่านั้นที่มีสิทธิ์ยกเลิกคำขออาจารย์ที่ปรึกษา" };
  }

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: {
      advisorId: null,
      status: "FORMING",
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function advisorRespondAction(groupId: string, accept: boolean) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });

  if (!group || group.advisorId !== user.id) {
    return { error: "เฉพาะอาจารย์ที่ปรึกษาที่ได้รับการร้องขอเท่านั้นที่มีสิทธิ์ตอบรับกลุ่มนี้" };
  }

  if (accept) {
    // Lock the group & auto-pass Tier 1 (Advisor approval = 1/3 of ทค.1)
    await prisma.$transaction([
      prisma.projectGroup.update({
        where: { id: groupId },
        data: {
          status: "ADVISOR_ACCEPTED",
          isLocked: true,
        },
      }),
      prisma.topicDefense.upsert({
        where: { groupId },
        create: {
          groupId,
          status: "WAITING_TK1",
          tk1Status: "NOT_SUBMITTED",
        },
        update: {},
      }),
      prisma.groupMember.deleteMany({
        where: {
          groupId,
          status: "PENDING",
        },
      }),
    ]);

    // Notify all accepted members in one batched insert
    const acceptedMembers = group.members.filter((m) => m.status === "ACCEPTED");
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
    // Decline
    await prisma.projectGroup.update({
      where: { id: groupId },
      data: {
        advisorId: null,
        status: "FORMING",
        isLocked: false,
      },
    });

    // Notify all members in one batched insert
    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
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
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const tk1Note = (formData.get("tk1Note") as string)?.trim() || "";
  const file = formData.get("file") as File | null;

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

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

  let tk1FileUrl = group.topicDefense?.tk1FileUrl || null;
  let tk1FileName = group.topicDefense?.tk1FileName || null;

  if (file && file.size > 0) {
    const uploaded = await saveProtectedUpload({
      file,
      prefix: `tk1_${groupId}`,
      allowPptx: false,
    });
    if ("error" in uploaded) {
      return { error: uploaded.error };
    }
    tk1FileUrl = uploaded.filePath;
    tk1FileName = uploaded.fileName;
  }

  await prisma.topicDefense.upsert({
    where: { groupId },
    create: {
      groupId,
      status: "WAITING_TK1",
      tk1Status: "PENDING_INSTRUCTOR",
      tk1SubmittedAt: new Date(),
      tk1FileUrl,
      tk1FileName,
      tk1Note: tk1Note || null,
    },
    update: {
      status: "WAITING_TK1",
      tk1Status: "PENDING_INSTRUCTOR",
      tk1SubmittedAt: new Date(),
      tk1FileUrl,
      tk1FileName,
      tk1Note: tk1Note || null,
      tk1InstructorComment: null,
      tk1DeptHeadComment: null,
    },
  });

  // Instructors rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorReviewTk1Action(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const decision = (formData.get("decision") as string)?.trim(); // "APPROVE" | "APPROVE_BOTH" | "REQUEST_CHANGES"
  const comment = (formData.get("comment") as string)?.trim() || "";

  if (!groupId || !["APPROVE", "APPROVE_BOTH", "REQUEST_CHANGES"].includes(decision)) {
    return { error: "ข้อมูลการพิจารณา ทค.1 ไม่ถูกต้อง" };
  }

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

  if (decision === "APPROVE_BOTH" && !isDepartmentHeadUser(user) && !isSuperAdmin(user)) {
    return { error: "เฉพาะผู้ที่ดำรงตำแหน่งหัวหน้าแผนกด้วยเท่านั้นจึงจะลงนามควบ 2 ตำแหน่งได้" };
  }

  if (decision === "REQUEST_CHANGES" && !comment) {
    return { error: "กรุณาระบุเหตุผลหรือสิ่งที่ต้องแก้ไขก่อนส่งกลับให้นักศึกษา" };
  }

  const nextDefenseStatus =
    group.track?.defenseSchedulingMode === "STUDENT_BOOKING"
      ? "WAITING_EXPERT"
      : "READY_FOR_SCHEDULE";

  if (decision === "APPROVE_BOTH") {
    await prisma.topicDefense.upsert({
      where: { groupId },
      create: {
        groupId,
        tk1Status: "APPROVED",
        tk1InstructorApprovedAt: new Date(),
        tk1InstructorApprovedById: user.id,
        tk1InstructorComment: comment || "อนุมัติหัวข้อ (อาจารย์ประจำวิชา)",
        tk1DeptHeadApprovedAt: new Date(),
        tk1DeptHeadApprovedById: user.id,
        tk1DeptHeadComment: comment || "อนุมัติหัวข้อ (หัวหน้าแผนก)",
        status: nextDefenseStatus,
      },
      update: {
        tk1Status: "APPROVED",
        tk1InstructorApprovedAt: new Date(),
        tk1InstructorApprovedById: user.id,
        tk1InstructorComment: comment || "อนุมัติหัวข้อ (อาจารย์ประจำวิชา)",
        tk1DeptHeadApprovedAt: new Date(),
        tk1DeptHeadApprovedById: user.id,
        tk1DeptHeadComment: comment || "อนุมัติหัวข้อ (หัวหน้าแผนก)",
        status: nextDefenseStatus,
      },
    });

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "อนุมัติ ทค.1 ครบ 3 ท่านแล้ว! ปลดล็อกสิทธิ์สอบหัวข้อ 🎉",
          message: `${user.name} (อาจารย์ประจำวิชา & หัวหน้าแผนก) ได้ลงนามอนุมัติ ทค.1 เรียบร้อยแล้ว ขณะนี้กลุ่มของท่านมีสิทธิ์เข้าสอบเสนอหัวข้อแล้ว`,
          link: "/defense",
        })),
      });
    }
  } else if (decision === "APPROVE") {
    await prisma.topicDefense.upsert({
      where: { groupId },
      create: {
        groupId,
        tk1Status: "PENDING_DEPT_HEAD",
        tk1InstructorApprovedAt: new Date(),
        tk1InstructorApprovedById: user.id,
        tk1InstructorComment: comment || "ผ่านความเห็นชอบจากอาจารย์ประจำวิชา",
        status: "WAITING_TK1",
      },
      update: {
        tk1Status: "PENDING_DEPT_HEAD",
        tk1InstructorApprovedAt: new Date(),
        tk1InstructorApprovedById: user.id,
        tk1InstructorComment: comment || "ผ่านความเห็นชอบจากอาจารย์ประจำวิชา",
        status: "WAITING_TK1",
      },
    });

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "ทค.1 ผ่านอาจารย์ประจำวิชาแล้ว (2/3) ✓",
          message: "คำร้อง ทค.1 ของท่านถูกส่งต่อไปยังหัวหน้าแผนกเพื่อลงนามอนุมัติขั้นที่ 3",
          link: "/defense",
        })),
      });
    }
  } else {
    await prisma.topicDefense.upsert({
      where: { groupId },
      create: {
        groupId,
        tk1Status: "CHANGES_REQUESTED_INSTRUCTOR",
        tk1InstructorComment: comment,
        status: "WAITING_TK1",
      },
      update: {
        tk1Status: "CHANGES_REQUESTED_INSTRUCTOR",
        tk1InstructorComment: comment,
        status: "WAITING_TK1",
      },
    });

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
  const user = await getCurrentUser();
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

  if (decision === "APPROVE") {
    const nextDefenseStatus =
      group.track?.defenseSchedulingMode === "STUDENT_BOOKING"
        ? "WAITING_EXPERT"
        : "READY_FOR_SCHEDULE";

    await prisma.topicDefense.update({
      where: { groupId },
      data: {
        tk1Status: "APPROVED",
        tk1DeptHeadApprovedAt: new Date(),
        tk1DeptHeadApprovedById: user.id,
        tk1DeptHeadComment: comment || "อนุมัติหัวข้อโดยหัวหน้าแผนกวิชา",
        status: nextDefenseStatus,
      },
    });

    if (group.members.length > 0) {
      await prisma.notification.createMany({
        data: group.members.map((m) => ({
          userId: m.userId,
          title: "หัวหน้าแผนกอนุมัติ ทค.1 แล้ว! ปลดล็อกสิทธิ์สอบหัวข้อ 🎉",
          message:
            group.track?.defenseSchedulingMode === "STUDENT_BOOKING"
              ? "ทค.1 ผ่านครบ 3 ท่านแล้ว! ขณะนี้สามารถเชิญอาจารย์ผู้เชี่ยวชาญและนัดสอบหัวข้อได้ทันที"
              : "ทค.1 ผ่านครบ 3 ท่านแล้ว! รออาจารย์ประจำวิชาจัดตารางสอบนำเสนอหัวข้อรอบปกติ",
          link: "/defense",
        })),
      });
    }
  } else {
    await prisma.topicDefense.update({
      where: { groupId },
      data: {
        tk1Status: "CHANGES_REQUESTED_DEPT_HEAD",
        tk1DeptHeadComment: comment,
        status: "WAITING_TK1",
      },
    });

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
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const expertId = (formData.get("expertId") as string)?.trim();
  const expertInviteDetails = (formData.get("expertInviteDetails") as string)?.trim() || "";

  if (!groupId || !expertId) {
    return { error: "กรุณาเลือกอาจารย์ผู้เชี่ยวชาญที่ต้องการเชิญ" };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!group.advisorId || !group.isLocked) {
    return { error: "ต้องมีอาจารย์ที่ปรึกษากดยอมรับก่อน จึงจะเชิญอาจารย์ผู้เชี่ยวชาญได้" };
  }
  if (group.topicDefense?.tk1Status !== "APPROVED") {
    return { error: "ต้องผ่านการอนุมัติ ทค.1 ครบ 3 ท่าน (ที่ปรึกษา → ประจำวิชา → หัวหน้าแผนก) ก่อนจึงจะเชิญผู้เชี่ยวชาญเพื่อนัดสอบได้" };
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

  await prisma.topicDefense.update({
    where: { groupId },
    data: {
      expertId,
      expertInviteDetails,
      expertStatus: "PENDING",
      status: "EXPERT_PENDING",
      expertRespondedAt: null,
      expertRejectReason: null,
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: { status: "TOPIC_DEFENSE_REQUESTED" },
  });

  // Experts rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentCancelOrReinviteExpertAction(formData: FormData) {
  const user = await getCurrentUser();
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
    ["INSTRUCTOR_REQUESTED", "SCHEDULED", "PASSED", "CONDITIONAL_PASSED"].includes(
      currentDefenseStatus
    ) &&
    !isSuperAdmin(user)
  ) {
    return {
      error:
        "ไม่สามารถเปลี่ยนอาจารย์ผู้เชี่ยวชาญได้หลังจากยื่นขอนัดสอบต่ออาจารย์ประจำวิชาหรือยืนยันตารางสอบแล้ว",
    };
  }

  await prisma.topicDefense.update({
    where: { groupId },
    data: {
      expertId: null,
      expertStatus: "NONE",
      status: "WAITING_EXPERT",
      expertInviteDetails: null,
      expertRejectReason: null,
      proposedDate: null,
      instructorRequestDetails: null,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function expertRespondDefenseInvitationAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const defenseId = (formData.get("defenseId") as string)?.trim();
  const responseType = (formData.get("response") as string)?.trim(); // "ACCEPT" | "REJECT"
  const reason = (formData.get("reason") as string)?.trim() || "";

  if (!defenseId) return { error: "ไม่พบข้อมูลการสอบ" };

  const defense = await prisma.topicDefense.findUnique({
    where: { id: defenseId },
    include: { group: { include: { members: true } } },
  });

  if (!defense) return { error: "ไม่พบข้อมูลการสอบ" };
  if (defense.expertId !== user.id && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์ตอบรับคำเชิญนี้" };
  }

  const isAccept = responseType === "ACCEPT";

  await prisma.topicDefense.update({
    where: { id: defenseId },
    data: {
      expertStatus: isAccept ? "ACCEPTED" : "REJECTED",
      expertRespondedAt: new Date(),
      expertRejectReason: isAccept ? null : reason || "ติดภารกิจอื่น",
      status: isAccept ? "EXPERT_ACCEPTED" : "WAITING_EXPERT",
    },
  });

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
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const proposedDateStr = (formData.get("proposedDate") as string)?.trim();
  const room = (formData.get("room") as string)?.trim() || "";
  const instructorRequestDetails = (formData.get("instructorRequestDetails") as string)?.trim() || "";
  const file = formData.get("file") as File | null;

  if (!groupId || !proposedDateStr) {
    return { error: "กรุณาระบุวันและเวลาที่เสนอขอเข้าสอบ" };
  }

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

  if (group.topicDefense?.expertStatus !== "ACCEPTED") {
    return { error: "ต้องได้รับการตอบรับจากอาจารย์ผู้เชี่ยวชาญก่อน จึงจะยื่นขอสอบต่ออาจารย์ประจำวิชาได้" };
  }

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

  const proposedDate = new Date(proposedDateStr);
  const targetRoom = room || "ตามที่อาจารย์นัดหมาย";

  await prisma.topicDefense.update({
    where: { groupId },
    data: {
      proposedDate,
      room: targetRoom,
      instructorRequestDetails,
      presentationUrl: presentationUrl || group.topicDefense.presentationUrl,
      status: "INSTRUCTOR_REQUESTED",
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: { status: "TOPIC_DEFENSE_REQUESTED" },
  });

  // Track Instructors rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorAdjustOrConfirmDefenseAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const scheduledDateStr = (formData.get("scheduledDate") as string)?.trim();
  const room = (formData.get("room") as string)?.trim() || "";
  const examNote = (formData.get("examNote") as string)?.trim() || "";
  const expertIdRaw = (formData.get("expertId") as string)?.trim() || "";

  if (!groupId || !scheduledDateStr) {
    return { error: "กรุณาระบุวันและเวลาสอบที่กำหนด" };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      members: true,
      advisor: true,
      track: true,
      topicDefense: { include: { expert: true } },
    },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์กำหนด/ปรับเปลี่ยนเวลาสอบ" };
  }

  if (group.topicDefense?.tk1Status !== "APPROVED" && !isSuperAdmin(user)) {
    return { error: "กลุ่มนี้ยังไม่ผ่านการอนุมัติ ทค.1 ครบ 3 ท่าน จึงยังไม่สามารถกำหนดวันสอบได้" };
  }

  let nextExpertId = group.topicDefense?.expertId || null;
  let nextExpertStatus = group.topicDefense?.expertStatus || "NONE";

  if (expertIdRaw && expertIdRaw !== nextExpertId) {
    const activeInstructorIds = await getActiveTermInstructorIds();
    const expertUser = await prisma.user.findUnique({
      where: { id: expertIdRaw },
      select: { id: true, role: true, isAdmin: true },
    });
    if (
      expertIdRaw === group.advisorId ||
      !expertUser ||
      expertUser.role === "STUDENT" ||
      expertUser.role === "INSTRUCTOR" ||
      expertUser.isAdmin ||
      activeInstructorIds.has(expertIdRaw)
    ) {
      return {
        error: "อาจารย์ผู้เชี่ยวชาญต้องไม่ใช่อาจารย์ที่ปรึกษาของกลุ่มและต้องไม่ใช่อาจารย์ประจำวิชา",
      };
    }
    nextExpertId = expertIdRaw;
    nextExpertStatus = "ACCEPTED";
  }

  const scheduledDate = new Date(scheduledDateStr);

  await prisma.topicDefense.upsert({
    where: { groupId },
    create: {
      groupId,
      tk1Status: "APPROVED",
      expertId: nextExpertId,
      expertStatus: nextExpertStatus,
      scheduledDate,
      room: room || "ห้องสอบโครงงาน",
      examNote: examNote || null,
      status: "SCHEDULED",
    },
    update: {
      expertId: nextExpertId,
      expertStatus: nextExpertStatus,
      scheduledDate,
      room: room || "ห้องสอบโครงงาน",
      examNote: examNote || null,
      status: "SCHEDULED",
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: { status: "TOPIC_DEFENSE_SCHEDULED" },
  });

  // Notify group members (students only)
  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "ยืนยันกำหนดการสอบนำเสนอหัวข้อแล้ว 📅",
        message: `ตารางสอบกลุ่ม ${group.projectCode || ""} (${group.titleTh}) วันที่ ${scheduledDate.toLocaleString("th-TH")} สถานที่: ${room || "ห้องสอบโครงงาน"}`,
        link: "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorRecordTopicDefenseAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const status = (formData.get("status") as string)?.trim(); // "PASSED" | "CONDITIONAL_PASSED" | "REVISION_REQUIRED" | "MISSED"
  const examNote = (formData.get("examNote") as string)?.trim() || "";
  const conditionNote = (formData.get("conditionNote") as string)?.trim() || "";

  if (!groupId || !["PASSED", "CONDITIONAL_PASSED", "REVISION_REQUIRED", "MISSED"].includes(status)) {
    return { error: "ข้อมูลผลการสอบไม่ถูกต้อง" };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, track: true, topicDefense: true },
  });

  if (!group) {
    return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  }
  if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของระดับ/สาขานี้เท่านั้นที่มีสิทธิ์บันทึกผลการสอบ" };
  }

  const isPassed = status === "PASSED";
  const isConditional = status === "CONDITIONAL_PASSED";
  const isRetryNeeded = status === "REVISION_REQUIRED" || status === "MISSED";

  const defaultNote = isPassed
    ? "อนุมัติผ่านการสอบหัวข้อเรียบร้อย"
    : isConditional
    ? "ผ่านการสอบหัวข้อแบบมีเงื่อนไข"
    : status === "MISSED"
    ? "ไม่สามารถเข้าสอบรอบปกติได้ / ขาดสอบ — เปิดสิทธิ์ให้นักศึกษานัดสอบรอบแก้ตัวเอง"
    : "ไม่ผ่านการสอบหัวข้อ — เปิดสิทธิ์ให้นักศึกษาเชิญผู้เชี่ยวชาญและนัดสอบแก้ตัวใหม่";

  await prisma.topicDefense.upsert({
    where: { groupId },
    create: {
      groupId,
      tk1Status: "APPROVED",
      status,
      examNote: examNote || defaultNote,
      conditionNote: isConditional ? conditionNote || examNote : null,
      conditionCleared: isPassed,
      examinedAt: new Date(),
    },
    update: {
      status,
      examNote: examNote || defaultNote,
      conditionNote: isConditional ? conditionNote || examNote : null,
      conditionCleared: isPassed,
      examinedAt: new Date(),
      ...(isRetryNeeded
        ? {
            attemptNumber: { increment: 1 },
            scheduledDate: null,
          }
        : {}),
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: {
      status: isPassed
        ? "TOPIC_DEFENSE_PASSED"
        : isConditional
        ? "TOPIC_DEFENSE_SCHEDULED"
        : "TOPIC_DEFENSE_REVISION",
    },
  });

  // Notify members
  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: isPassed
          ? "ผ่านการสอบนำเสนอหัวข้อแล้ว 🎉"
          : isConditional
          ? "ผลสอบหัวข้อ: ผ่านแบบมีเงื่อนไข ⚠️"
          : status === "MISSED"
          ? "แจ้งสถานะ: สอบไม่ทัน / ขาดสอบ ⏳"
          : "ผลสอบหัวข้อ: ไม่ผ่าน / นัดสอบแก้ตัวใหม่ 🔄",
        message: isPassed
          ? "อาจารย์ประจำวิชาได้อนุมัติผ่านการสอบหัวข้อเรียบร้อยแล้ว ระบบปลดล็อกให้ส่งบทที่ 1 และ ทค.2 ได้ทันที"
          : isConditional
          ? `ผ่านการสอบหัวข้อแบบมีเงื่อนไข (${conditionNote || examNote}) โปรดส่งเอกสาร ทค.1 ฉบับปรับปรุงให้อาจารย์ที่ปรึกษาตรวจรับรอง`
          : `(${examNote || defaultNote}) ระบบเปิดให้นักศึกษาเชิญอาจารย์ผู้เชี่ยวชาญและยื่นขอนัดสอบรอบใหม่ได้แล้ว`,
        link: isPassed ? "/chapters/CH1" : "/defense",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function studentSubmitDefenseConditionAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  const file = formData.get("file") as File | null;
  const note = (formData.get("note") as string)?.trim() || "";

  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true, advisor: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  const isMember = group.members.some((m) => m.userId === user.id && m.status === "ACCEPTED");
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่มีสิทธิ์ส่งงาน" };
  }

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

  await prisma.topicDefense.update({
    where: { groupId },
    data: {
      conditionFile: conditionFile || group.topicDefense?.conditionFile,
      examNote: note ? `หมายเหตุการแก้ไข: ${note}` : group.topicDefense?.examNote,
    },
  });

  // Advisors rely on live sidebar badge (/defense) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function advisorClearDefenseConditionAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const groupId = (formData.get("groupId") as string)?.trim();
  if (!groupId) return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true, topicDefense: true, track: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (
    group.advisorId !== user.id &&
    !isGroupInstructor(user, group) &&
    !isSuperAdmin(user)
  ) {
    return { error: "เฉพาะอาจารย์ที่ปรึกษาประจำกลุ่มเท่านั้นที่มีสิทธิ์รับรองการแก้เงื่อนไข" };
  }

  await prisma.topicDefense.update({
    where: { groupId },
    data: {
      status: "PASSED",
      conditionCleared: true,
      conditionApprovedAt: new Date(),
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: { status: "TOPIC_DEFENSE_PASSED" },
  });

  // Notify members
  if (group.members.length > 0) {
    await prisma.notification.createMany({
      data: group.members.map((m) => ({
        userId: m.userId,
        title: "ผ่านการสอบหัวข้อสมบูรณ์เรียบร้อยแล้ว 🎉",
        message: "อาจารย์ที่ปรึกษาได้รับรองเอกสารฉบับปรับปรุงตามเงื่อนไขเรียบร้อยแล้ว ระบบปลดล็อกให้ส่งบทที่ 1 และ ทค.2 ได้ทันที",
        link: "/chapters/CH1",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

// Backward-compatible wrappers
export async function requestTopicDefenseAction(groupId: string) {
  const fd = new FormData();
  fd.append("groupId", groupId);
  return studentCancelOrReinviteExpertAction(fd);
}

export async function scheduleTopicDefenseAction(formData: FormData) {
  return instructorAdjustOrConfirmDefenseAction(formData);
}

export async function gradeTopicDefenseAction(formData: FormData) {
  return instructorRecordTopicDefenseAction(formData);
}


