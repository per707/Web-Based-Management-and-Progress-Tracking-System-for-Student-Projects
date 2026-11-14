"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function updateAdvisorProfileAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADVISOR") {
    return { error: "เฉพาะอาจารย์ผู้เชี่ยวชาญเท่านั้นที่มีสิทธิ์แก้ไขโปรไฟล์นี้" };
  }

  const expertise = (formData.get("expertise") as string)?.trim() || null;
  const bio = (formData.get("bio") as string)?.trim() || null;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      expertise,
      bio,
    },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

