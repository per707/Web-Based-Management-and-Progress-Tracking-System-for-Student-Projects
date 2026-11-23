"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { addDays } from "date-fns";

export async function updateTrackScheduleAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const startDateStr = (formData.get("startDate") as string)?.trim();
  const defenseSchedulingMode =
    (formData.get("defenseSchedulingMode") as string)?.trim() || "INSTRUCTOR_FIRST";
  const academicYear = (formData.get("academicYear") as string)?.trim();
  const semesterRaw = formData.get("semester") as string | null;

  if (!trackId || !startDateStr) {
    return { error: "กรุณาระบุสาขา/ระดับและวันเริ่มต้นภาคเรียนให้ครบถ้วน" };
  }

  if (!["INSTRUCTOR_FIRST", "STUDENT_BOOKING"].includes(defenseSchedulingMode)) {
    return { error: "รูปแบบการนัดสอบไม่ถูกต้อง" };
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

  const startDate = new Date(startDateStr);

  // Only Admin can edit term-wide academicYear/semester labels
  if (isSuperAdmin(user) && academicYear && semesterRaw) {
    const semester = parseInt(semesterRaw, 10);
    if (!Number.isNaN(semester) && semester > 0) {
      await prisma.academicTerm.update({
        where: { id: track.termId },
        data: { academicYear, semester },
      });
    }
  }

  await prisma.courseTrack.update({
    where: { id: trackId },
    data: {
      startDate,
      defenseSchedulingMode,
    },
  });

  // Recalculate 1..totalWeeks (18 for PVC, 15 for PVS)
  const schedulePromises = [];
  for (let i = 1; i <= track.totalWeeks; i++) {
    const start = addDays(startDate, (i - 1) * 7);
    const end = addDays(start, 6);
    end.setHours(23, 59, 59, 999);

    schedulePromises.push(
      prisma.weeklyTk2Schedule.upsert({
        where: {
          trackId_weekNumber: {
            trackId,
            weekNumber: i,
          },
        },
        update: { startDate: start, endDate: end },
        create: {
          trackId,
          weekNumber: i,
          title: `สัปดาห์ที่ ${i}`,
          startDate: start,
          endDate: end,
        },
      })
    );
  }
  await Promise.all(schedulePromises);

  revalidatePath("/", "layout");
  return { success: true };
}

export async function extendWeekDeadlineAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const weekNumber = parseInt(formData.get("weekNumber") as string, 10);
  const newEndDateStr = (formData.get("newEndDate") as string)?.trim();

  if (!trackId || Number.isNaN(weekNumber) || !newEndDateStr) {
    return { error: "กรุณาระบุข้อมูลสัปดาห์และวันหมดเขตใหม่ให้ครบถ้วน" };
  }

  const track = await prisma.courseTrack.findUnique({
    where: { id: trackId },
    select: { id: true, instructorId: true },
  });

  if (!track) {
    return { error: "ไม่พบข้อมูลสาขาวิชา" };
  }

  if (track.instructorId !== user.id && !isSuperAdmin(user)) {
    return { error: "ไม่มีสิทธิ์ปรับวันส่งของสาขาวิชานี้" };
  }

  await prisma.weeklyTk2Schedule.update({
    where: {
      trackId_weekNumber: {
        trackId,
        weekNumber,
      },
    },
    data: { endDate: new Date(newEndDateStr) },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function updateSemesterStartDateAction(formData: FormData) {
  return updateTrackScheduleAction(formData);
}

