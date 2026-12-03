"use server";

import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function markNotificationReadAction(notificationId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId: user.id,
    },
    data: {
      isRead: true,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function markAllNotificationsReadAction() {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  await prisma.notification.updateMany({
    where: {
      userId: user.id,
      isRead: false,
    },
    data: {
      isRead: true,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function deleteNotificationAction(notificationId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  await prisma.notification.deleteMany({
    where: {
      id: notificationId,
      userId: user.id,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

export async function clearAllNotificationsAction() {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  await prisma.notification.deleteMany({
    where: {
      userId: user.id,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

