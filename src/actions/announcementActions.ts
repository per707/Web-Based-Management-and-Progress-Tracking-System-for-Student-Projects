"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function createAnnouncementAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์ประกาศข่าวสาร" };
  }

  const title = (formData.get("title") as string)?.trim();
  const content = (formData.get("content") as string)?.trim();
  const isPinned = formData.get("isPinned") === "on";

  if (!title || !content) {
    return { error: "กรุณาระบุหัวข้อและเนื้อหาประกาศ" };
  }

  await prisma.announcement.create({
    data: {
      title,
      content,
      isPinned,
      authorId: user.id,
    },
  });

  // Broadcast notification to all students and advisors
  const targetUsers = await prisma.user.findMany({
    where: {
      role: { in: ["STUDENT", "ADVISOR"] },
    },
    select: { id: true },
  });

  if (targetUsers.length > 0) {
    const preview = content.length > 90 ? content.slice(0, 87) + "..." : content;
    await prisma.notification.createMany({
      data: targetUsers.map((u) => ({
        userId: u.id,
        title: `📢 ประกาศใหม่จากอาจารย์ประจำวิชา: ${title}`,
        message: preview,
        link: "/announcements",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteAnnouncementAction(id: string) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "ไม่มีสิทธิ์ลบประกาศ" };
  }

  await prisma.announcement.delete({
    where: { id },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function createGeneralExamScheduleAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์ประกาศกำหนดการสอบ" };
  }

  const title = (formData.get("title") as string)?.trim();
  const examType = (formData.get("examType") as string) || "TOPIC_DEFENSE";
  const examDateStr = formData.get("examDate") as string;
  const location = (formData.get("location") as string)?.trim() || "ห้องบรรยายรวม";
  const description = (formData.get("description") as string)?.trim() || null;

  if (!title || !examDateStr) {
    return { error: "กรุณากรอกข้อมูลการสอบให้ครบถ้วน" };
  }

  await prisma.examSchedule.create({
    data: {
      title,
      examType,
      examDate: new Date(examDateStr),
      location,
      description,
    },
  });

  // Broadcast notification for new exam schedule
  const targetUsersForExam = await prisma.user.findMany({
    where: {
      role: { in: ["STUDENT", "ADVISOR"] },
    },
    select: { id: true },
  });

  if (targetUsersForExam.length > 0) {
    const formattedDate = new Date(examDateStr).toLocaleString("th-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    await prisma.notification.createMany({
      data: targetUsersForExam.map((u) => ({
        userId: u.id,
        title: `📅 มีการกำหนดการสอบใหม่: ${title}`,
        message: `วันเวลาสอบ: ${formattedDate} ณ ${location}`,
        link: "/exam-schedule",
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteGeneralExamScheduleAction(id: string) {
  const user = await getCurrentUser();
  if (!user || user.role !== "INSTRUCTOR") {
    return { error: "ไม่มีสิทธิ์ลบกำหนดการสอบ" };
  }

  await prisma.examSchedule.delete({
    where: { id },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

