"use server";

// Group formation and Topic Defense server actions

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin, SUBMISSIONS_BUCKET } from "@/lib/supabase";
import fs from "node:fs/promises";
import path from "node:path";

export async function createProjectGroupAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const titleTh = (formData.get("titleTh") as string)?.trim();
  const titleEn = (formData.get("titleEn") as string)?.trim() || null;

  if (!titleTh) {
    return { error: "กรุณาระบุชื่อโครงงานภาษาไทย" };
  }

  // Check if student is already in an accepted group
  const existingMembership = await prisma.groupMember.findFirst({
    where: { userId: user.id, status: "ACCEPTED" },
  });
  if (existingMembership) {
    return { error: "คุณมีกลุ่มโครงงานอยู่แล้ว ไม่สามารถสร้างกลุ่มซ้ำได้" };
  }

  const groupCount = await prisma.projectGroup.count();
  let nextNum = groupCount + 1;
  const latestGroup = await prisma.projectGroup.findFirst({
    where: { projectCode: { startsWith: "PRJ-2569-" } },
    orderBy: { projectCode: "desc" },
    select: { projectCode: true },
  });
  if (latestGroup?.projectCode) {
    const match = latestGroup.projectCode.match(/PRJ-2569-(\d+)/);
    if (match) {
      nextNum = Math.max(nextNum, parseInt(match[1], 10) + 1);
    }
  }
  const projectCode = `PRJ-2569-${String(nextNum).padStart(3, "0")}`;

  await prisma.projectGroup.create({
    data: {
      projectCode,
      titleTh,
      titleEn,
      status: "FORMING",
      isLocked: false,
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
  const titleEn = (formData.get("titleEn") as string)?.trim() || null;

  if (!groupId || !titleTh) {
    return { error: "กรุณาระบุชื่อโครงงานภาษาไทย" };
  }

  const membership = await prisma.groupMember.findFirst({
    where: { groupId, userId: user.id, status: "ACCEPTED" },
  });

  if (!membership) {
    return { error: "คุณไม่มีสิทธิ์แก้ไขข้อมูลกลุ่มโครงงานนี้" };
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

  // Clean up any uploaded physical files from Supabase Cloud Storage and local storage before deleting group
  for (const sub of group.submissions) {
    if (sub.filePath) {
      const fileName = path.basename(sub.filePath);
      try {
        await supabaseAdmin.storage.from(SUBMISSIONS_BUCKET).remove([fileName]);
      } catch (err) {
        console.warn("Could not remove file from Supabase Storage during group disband:", err);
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
    include: { members: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.isLocked) return { error: "กลุ่มนี้มีอาจารย์ที่ปรึกษาแล้ว ไม่สามารถเพิ่มสมาชิกได้อีก" };

  // Only accepted leader of this group can invite
  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && user.role !== "ADMIN") {
    return { error: "เฉพาะหัวหน้าโครงงานเท่านั้นที่มีสิทธิ์เชิญสมาชิกเข้ากลุ่ม" };
  }

  const targetStudent = await prisma.user.findFirst({
    where: { studentCode: studentCode.trim(), role: "STUDENT" },
  });

  if (!targetStudent) {
    return { error: `ไม่พบนักศึกษารหัส ${studentCode}` };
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
      include: { group: true },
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

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: { include: { user: true } } },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (group.isLocked) return { error: "กลุ่มได้รับการตอบรับจากอาจารย์ที่ปรึกษาแล้ว" };

  // Only accepted leader can request advisor
  const isLeader = group.members.some(
    (m) => m.userId === user.id && m.roleInGroup === "LEADER" && m.status === "ACCEPTED"
  );
  if (!isLeader && user.role !== "ADMIN") {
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

  // Create notification for the advisor
  await prisma.notification.create({
    data: {
      userId: advisorId,
      title: "มีกลุ่มโครงงานใหม่ยื่นขอเป็นที่ปรึกษา",
      message: `กลุ่ม ${group.projectCode || ""} (${group.titleTh}) ได้ยื่นคำขอแต่งตั้งท่านเป็นที่ปรึกษาโครงงาน`,
      link: "/advisor/requests",
    },
  });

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
    // Lock the group! Cannot edit members anymore
    await prisma.projectGroup.update({
      where: { id: groupId },
      data: {
        status: "ADVISOR_ACCEPTED",
        isLocked: true,
      },
    });

    // Automatically remove any lingering PENDING invites since the group is officially locked
    await prisma.groupMember.deleteMany({
      where: {
        groupId,
        status: "PENDING",
      },
    });

    // Notify all accepted members
    for (const m of group.members.filter((m) => m.status === "ACCEPTED")) {
      await prisma.notification.create({
        data: {
          userId: m.userId,
          title: "อาจารย์ที่ปรึกษากดยอมรับกลุ่มแล้ว 🎉",
          message: `${user.name} ได้กดยอมรับเป็นที่ปรึกษาโครงงานของท่านแล้ว (กลุ่มถูกล็อกสมาชิกเรียบร้อย สามารถยื่นขอสอบหัวข้อได้)`,
          link: "/defense",
        },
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

    // Notify all members
    for (const m of group.members) {
      await prisma.notification.create({
        data: {
          userId: m.userId,
          title: "อาจารย์ปฏิเสธคำขอเป็นที่ปรึกษา",
          message: `${user.name} ได้ปฏิเสธคำขอเป็นที่ปรึกษาโครงงาน ท่านสามารถเลือกยื่นขออาจารย์ท่านอื่นหรือยื่นใหม่ได้`,
          link: "/group",
        },
      });
    }
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function requestTopicDefenseAction(groupId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { topicDefense: true },
  });

  if (!group) return { error: "ไม่พบข้อมูลกลุ่ม" };
  if (!group.advisorId || !group.isLocked) {
    return { error: "ต้องมีอาจารย์ที่ปรึกษากดยอมรับก่อน จึงจะขอสอบนำเสนอหัวข้อได้" };
  }

  if (group.topicDefense) {
    if (group.topicDefense.status === "PASSED") {
      return { error: "กลุ่มของคุณสอบนำเสนอหัวข้อผ่านแล้ว" };
    }
    // Re-request if failed or revision
    await prisma.topicDefense.update({
      where: { groupId },
      data: {
        status: "REQUESTED",
        scheduledDate: null,
        room: null,
      },
    });
  } else {
    await prisma.topicDefense.create({
      data: {
        groupId,
        status: "REQUESTED",
      },
    });
  }

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: { status: "TOPIC_DEFENSE_REQUESTED" },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function scheduleTopicDefenseAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์กำหนดวันเวลาสอบ" };
  }

  const defenseId = formData.get("defenseId") as string;
  const dateStr = formData.get("scheduledDate") as string;
  const room = formData.get("room") as string;

  if (!defenseId || !dateStr) {
    return { error: "กรุณากรอกข้อมูลวันเวลาสอบให้ครบถ้วน" };
  }

  const defense = await prisma.topicDefense.update({
    where: { id: defenseId },
    data: {
      scheduledDate: new Date(dateStr),
      room: room || "ตามที่อาจารย์นัดหมาย",
      status: "SCHEDULED",
    },
  });

  await prisma.projectGroup.update({
    where: { id: defense.groupId },
    data: { status: "TOPIC_DEFENSE_SCHEDULED" },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function instructorRecordTopicDefenseAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์บันทึกผลการสอบหัวข้อ" };
  }

  const groupId = (formData.get("groupId") as string)?.trim();
  const status = (formData.get("status") as string)?.trim(); // "PASSED" | "REVISION_REQUIRED"
  const examNote = (formData.get("examNote") as string)?.trim() || "";

  if (!groupId) {
    return { error: "ไม่พบรหัสกลุ่มโครงงาน" };
  }

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });

  if (!group) {
    return { error: "ไม่พบข้อมูลกลุ่มโครงงาน" };
  }

  const isPassed = status === "PASSED";

  await prisma.topicDefense.upsert({
    where: { groupId },
    create: {
      groupId,
      status,
      examNote:
        examNote ||
        (isPassed
          ? "อนุมัติผ่านการสอบหัวข้อเรียบร้อย"
          : "ให้ปรับปรุงแก้ไข และให้นักศึกษานัดเวลากับอาจารย์ประจำวิชาใหม่เพื่อสอบแก้ตัว"),
      examinedAt: new Date(),
    },
    update: {
      status,
      examNote:
        examNote ||
        (isPassed
          ? "อนุมัติผ่านการสอบหัวข้อเรียบร้อย"
          : "ให้ปรับปรุงแก้ไข และให้นักศึกษานัดเวลากับอาจารย์ประจำวิชาใหม่เพื่อสอบแก้ตัว"),
      examinedAt: new Date(),
    },
  });

  await prisma.projectGroup.update({
    where: { id: groupId },
    data: {
      status: isPassed ? "TOPIC_DEFENSE_PASSED" : "TOPIC_DEFENSE_REVISION",
    },
  });

  // Notify members
  for (const m of group.members) {
    await prisma.notification.create({
      data: {
        userId: m.userId,
        title: isPassed
          ? "ผ่านการสอบนำเสนอหัวข้อแล้ว 🎉"
          : "ผลการสอบหัวข้อ: ให้ปรับปรุงแก้ไข / สอบแก้ตัว ⚠️",
        message: isPassed
          ? "อาจารย์ประจำวิชาได้อนุมัติผ่านการสอบหัวข้อเรียบร้อยแล้ว ระบบปลดล็อกให้ส่งเอกสารบทที่ 1 และ ทค.2 ได้ทันที"
          : `ผลสอบหัวข้อ: ให้ปรับปรุงแก้ไข (${examNote || "โปรดตรวจสอบข้อเสนอแนะ"}) — ให้นักศึกษานัดเวลากับอาจารย์ประจำวิชาใหม่เพื่อเข้าสอบรอบแก้ตัว`,
        link: isPassed ? "/chapters/CH1" : "/defense",
      },
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function gradeTopicDefenseAction(formData: FormData) {
  return instructorRecordTopicDefenseAction(formData);
}


