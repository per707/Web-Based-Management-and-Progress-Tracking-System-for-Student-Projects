"use server";

import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { validateTermScheduleBounds } from "@/lib/actionGuards";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  normalizeJoinCode,
  validateCurriculumCodeInput,
  validateJoinCodeFormat,
} from "@/lib/studentCode";
import {
  generateRandomJoinCode,
  hasExactJoinCodeConflict,
} from "@/lib/studentCodeServer";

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

  let parsedSemester: number | undefined;
  if (isSuperAdmin(user) && academicYear && semesterRaw) {
    const sem = Number(semesterRaw.trim());
    const boundsErr = validateTermScheduleBounds(sem);
    if (boundsErr) {
      return { error: boundsErr };
    }
    parsedSemester = sem;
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
  try {
    await prisma.$transaction(async (tx) => {
      // Only Admin can edit term-wide academicYear/semester labels
      if (isSuperAdmin(user) && academicYear && parsedSemester !== undefined) {
        await tx.academicTerm.update({
          where: { id: track.termId },
          data: { academicYear, semester: parsedSemester },
        });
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
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "ภาคเรียนและปีการศึกษานี้มีอยู่ในระบบแล้ว" };
    }
    throw err;
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function extendWeekDeadlineAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = (formData.get("trackId") as string)?.trim();
  const weekNumberRaw = ((formData.get("weekNumber") as string) || "").trim();
  const weekNumber = Number(weekNumberRaw);
  const newEndDateStr = (formData.get("newEndDate") as string)?.trim();

  if (!trackId || !weekNumberRaw || !newEndDateStr) {
    return { error: "กรุณาระบุข้อมูลสัปดาห์และวันหมดเขตใหม่ให้ครบถ้วน" };
  }

  const weekBoundsErr = validateTermScheduleBounds(1, weekNumber);
  if (weekBoundsErr) {
    return { error: weekBoundsErr };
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

export async function updateTrackRegistrationSettingsAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const trackId = ((formData.get("trackId") as string) || "").trim();
  const mode = ((formData.get("mode") as string) || "SAVE").trim();
  const joinCodeRaw = (formData.get("joinCode") as string) || "";
  const isRegistrationOpenRaw = (formData.get("isRegistrationOpen") as string) || "";
  const curriculumCodeRaw = formData.get("curriculumCode") as string | null;
  const majorNameRaw = formData.get("majorName") as string | null;

  if (!trackId) {
    return { error: "ไม่พบข้อมูลสาขาวิชาที่ต้องการตั้งค่า" };
  }

  const track = await prisma.courseTrack.findUnique({
    where: { id: trackId },
    include: { term: { select: { academicYear: true } } },
  });

  if (!track) {
    return { error: "ไม่พบข้อมูลสาขาวิชาที่ต้องการตั้งค่า" };
  }

  const isAdmin = isSuperAdmin(user);
  if (track.instructorId !== user.id && !isAdmin) {
    return {
      error: "เฉพาะอาจารย์ประจำวิชาที่รับผิดชอบสาขานี้หรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์แก้ไข",
    };
  }

  let nextJoinCode = track.joinCode;
  if (mode === "GENERATE") {
    let candidate = generateRandomJoinCode();
    for (let i = 0; i < 5; i++) {
      if (!(await hasExactJoinCodeConflict(candidate, track.id))) {
        break;
      }
      candidate = generateRandomJoinCode();
    }
    nextJoinCode = candidate;
  } else {
    const err = validateJoinCodeFormat(joinCodeRaw);
    if (err) return { error: err };
    nextJoinCode = normalizeJoinCode(joinCodeRaw);
    if (await hasExactJoinCodeConflict(nextJoinCode, track.id)) {
      return {
        error: "รหัสเข้าห้องเรียนนี้ซ้ำกับสาขาหรือภาคเรียนอื่น กรุณาใช้รหัสอื่น",
      };
    }
  }

  const nextIsOpen =
    isRegistrationOpenRaw === "true"
      ? true
      : isRegistrationOpenRaw === "false"
      ? false
      : track.isRegistrationOpen;

  let nextCurriculumCode = track.curriculumCode;
  let nextMajorName = track.majorName;

  if (isAdmin && curriculumCodeRaw !== null) {
    const parsedCurr = validateCurriculumCodeInput(curriculumCodeRaw);
    if (!parsedCurr.ok) {
      return { error: parsedCurr.error };
    }
    nextCurriculumCode = parsedCurr.normalized;
  }

  if (isAdmin && majorNameRaw !== null) {
    const trimmedMajor = majorNameRaw.trim();
    if (!trimmedMajor) {
      return { error: "กรุณาระบุชื่อสาขางาน" };
    }
    if (trimmedMajor.length > 120) {
      return { error: "ชื่อสาขางานยาวเกินกำหนด (สูงสุด 120 ตัวอักษร)" };
    }
    nextMajorName = trimmedMajor;
  }

  try {
    await prisma.courseTrack.update({
      where: { id: track.id },
      data: {
        joinCode: nextJoinCode,
        isRegistrationOpen: nextIsOpen,
        curriculumCode: nextCurriculumCode,
        majorName: nextMajorName,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return {
        error: `รหัสเข้าห้องเรียน "${nextJoinCode}" ถูกใช้งานแล้วในสาขาหรือภาคเรียนอื่น กรุณาใช้รหัสอื่น`,
      };
    }
    throw err;
  }

  revalidatePath("/", "layout");
  revalidatePath("/instructor/schedule");
  return {
    success: true,
    joinCode: nextJoinCode,
    isRegistrationOpen: nextIsOpen,
    curriculumCode: nextCurriculumCode,
    majorName: nextMajorName,
  };
}

