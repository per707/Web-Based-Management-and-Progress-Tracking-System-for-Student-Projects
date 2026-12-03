"use server";

import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;

function parseBangkokDateInput(raw: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T00:00:00+07:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    return new Date(`${raw}+07:00`);
  }
  return new Date(raw);
}

export async function updateTrackScheduleAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const startDateStr = (formData.get("startDate") as string)?.trim();
  const academicYear = (formData.get("academicYear") as string)?.trim();
  const semesterRaw = formData.get("semester") as string | null;

  if (!trackId || !startDateStr) {
    return { error: "กรุณาระบุสาขา/ระดับและวันเริ่มต้นภาคเรียนให้ครบถ้วน" };
  }

  const startDate = parseBangkokDateInput(startDateStr);
  if (Number.isNaN(startDate.getTime())) {
    return { error: "รูปแบบวันเริ่มต้นภาคเรียนไม่ถูกต้อง" };
  }

  const track = await prisma.courseTrack.findUnique({
    where: { id: trackId },
    include: { term: true },
  });

  if (!track) {
    return { error: "ไม่พบข้อมูลรุ่น/สาขาวิชาที่ต้องการตั้งค่า" };
  }

  const canManage = track.instructorId === user.id || isSuperAdmin(user);
  if (!canManage) {
    return { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้หรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ตั้งค่า" };
  }

  // Run term update, track update, and single bulk upsert for all 15-18 weekly schedules in 1 atomic transaction
  await prisma.$transaction(async (tx) => {
    // Only Admin can edit term-wide academicYear/semester labels
    if (isSuperAdmin(user) && academicYear && semesterRaw) {
      const semester = parseInt(semesterRaw, 10);
      if (!Number.isNaN(semester) && semester > 0) {
        await tx.academicTerm.update({
          where: { id: track.termId },
          data: { academicYear, semester },
        });
      }
    }

    await tx.courseTrack.update({
      where: { id: trackId },
      data: {
        startDate,
        defenseSchedulingMode: "STUDENT_BOOKING",
      },
    });

    const values = Array.from({ length: track.totalWeeks }, (_, idx) => {
      const weekNumber = idx + 1;
      const start = new Date(startDate.getTime() + idx * 7 * DAY_MS);
      const end = new Date(start.getTime() + 7 * DAY_MS - 1);
      return Prisma.sql`(${crypto.randomUUID()}, ${trackId}, ${weekNumber}, ${`สัปดาห์ที่ ${weekNumber}`}, ${start}, ${end}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`;
    });

    if (values.length > 0) {
      await tx.$executeRaw`
        INSERT INTO "WeeklyTk2Schedule" ("id", "trackId", "weekNumber", "title", "startDate", "endDate", "createdAt", "updatedAt")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("trackId", "weekNumber")
        DO UPDATE SET
          "startDate" = EXCLUDED."startDate",
          "endDate" = EXCLUDED."endDate",
          "updatedAt" = CURRENT_TIMESTAMP
      `;
    }
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function extendWeekDeadlineAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const weekNumber = parseInt(formData.get("weekNumber") as string, 10);
  const newEndDateStr = (formData.get("newEndDate") as string)?.trim();

  if (!trackId || Number.isNaN(weekNumber) || !newEndDateStr) {
    return { error: "กรุณาระบุข้อมูลสัปดาห์และวันหมดเขตใหม่ให้ครบถ้วน" };
  }

  const newEndDate = parseBangkokDateInput(newEndDateStr);
  if (Number.isNaN(newEndDate.getTime())) {
    return { error: "รูปแบบวันหมดเขตใหม่ไม่ถูกต้อง" };
  }

  const [track, schedule] = await Promise.all([
    prisma.courseTrack.findUnique({
      where: { id: trackId },
      select: { id: true, instructorId: true },
    }),
    prisma.weeklyTk2Schedule.findUnique({
      where: {
        trackId_weekNumber: {
          trackId,
          weekNumber,
        },
      },
      select: { id: true, startDate: true },
    }),
  ]);

  if (!track) {
    return { error: "ไม่พบข้อมูลสาขาวิชา" };
  }

  if (track.instructorId !== user.id && !isSuperAdmin(user)) {
    return { error: "ไม่มีสิทธิ์ปรับวันส่งของสาขาวิชานี้" };
  }

  if (!schedule) {
    return { error: `ไม่พบตารางกำหนดการของสัปดาห์ที่ ${weekNumber}` };
  }

  if (newEndDate < schedule.startDate) {
    return { error: "วันหมดเขตใหม่ต้องไม่น้อยกว่าวันเริ่มต้นของสัปดาห์นั้น" };
  }

  await prisma.weeklyTk2Schedule.update({
    where: { id: schedule.id },
    data: { endDate: newEndDate },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

