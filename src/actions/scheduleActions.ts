"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addDays } from "date-fns";

export async function updateSemesterStartDateAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "INSTRUCTOR" && user.role !== "ADMIN")) {
    return { error: "ไม่มีสิทธิ์ตั้งค่าภาคเรียน" };
  }

  const startDateStr = formData.get("startDate") as string;
  const academicYear = (formData.get("academicYear") as string) || "2569";
  const semester = parseInt((formData.get("semester") as string) || "1", 10);

  if (!startDateStr) return { error: "กรุณาระบุวันเริ่มต้นภาคเรียน" };

  const startDate = new Date(startDateStr);

  await prisma.semesterConfig.upsert({
    where: { id: "CURRENT" },
    update: { startDate, academicYear, semester },
    create: { id: "CURRENT", startDate, academicYear, semester, totalWeeks: 18 },
  });

  // Re-calculate all 18 weekly dates
  for (let i = 1; i <= 18; i++) {
    const start = addDays(startDate, (i - 1) * 7);
    const end = addDays(start, 6);
    end.setHours(23, 59, 59, 999);

    await prisma.weeklyTk2Schedule.upsert({
      where: { weekNumber: i },
      update: { startDate: start, endDate: end },
      create: {
        weekNumber: i,
        title: `สัปดาห์ที่ ${i}`,
        startDate: start,
        endDate: end,
      },
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function extendWeekDeadlineAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "INSTRUCTOR" && user.role !== "ADMIN")) {
    return { error: "ไม่มีสิทธิ์ปรับวันส่ง" };
  }

  const weekNumber = parseInt(formData.get("weekNumber") as string, 10);
  const newEndDateStr = formData.get("newEndDate") as string;

  if (!newEndDateStr) return { error: "กรุณาระบุวันหมดเขตใหม่" };

  await prisma.weeklyTk2Schedule.update({
    where: { weekNumber },
    data: { endDate: new Date(newEndDateStr) },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

