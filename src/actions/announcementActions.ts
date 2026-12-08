"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  validateTextLength,
} from "@/lib/textLimits";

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

  const titleErr = validateTextLength(title, MAX_TITLE_LENGTH, "หัวข้อประกาศ");
  if (titleErr) return { error: titleErr };
  const contentErr = validateTextLength(content, MAX_DESCRIPTION_LENGTH, "เนื้อหาประกาศ");
  if (contentErr) return { error: contentErr };

  await prisma.announcement.create({
    data: {
      title,
      content,
      isPinned,
      authorId: user.id,
    },
  });

  // Broadcast notification only to students in this instructor's track/major
  const trackIds = (user.instructedTracks || []).map((t: { id: string }) => t.id);
  const trackCodes = (user.instructedTracks || []).map((t: { code: string }) => t.code);

  const targetUsers =
    trackIds.length > 0 || trackCodes.length > 0
      ? await prisma.user.findMany({
          where: {
            role: "STUDENT",
            OR: [
              ...(trackIds.length > 0
                ? [
                    {
                      groupMemberships: {
                        some: {
                          status: "ACCEPTED",
                          group: { trackId: { in: trackIds } },
                        },
                      },
                    },
                  ]
                : []),
              ...(trackCodes.length > 0
                ? [
                    {
                      groupMemberships: {
                        none: { status: "ACCEPTED" },
                      },
                      majorCode: { in: trackCodes },
                    },
                  ]
                : []),
            ],
          },
          select: { id: true },
        })
      : [];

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

export async function deleteAnnouncementAction(input: string | FormData) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "INSTRUCTOR" && !isSuperAdmin(user))) {
    return { error: "ไม่มีสิทธิ์ลบประกาศ" };
  }

  const id =
    typeof input === "string"
      ? input.trim()
      : ((input.get("announcementId") as string) || "").trim();

  if (!id) {
    return { error: "ไม่พบรหัสประกาศที่ต้องการลบ" };
  }

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { id: true, authorId: true },
  });

  if (!announcement) {
    return { error: "ไม่พบประกาศที่ต้องการลบ" };
  }

  if (announcement.authorId !== user.id && !isSuperAdmin(user)) {
    return { error: "คุณสามารถลบได้เฉพาะประกาศของสาขาที่ตนเองเป็นผู้โพสต์เท่านั้น" };
  }

  await prisma.announcement.delete({
    where: { id },
  });

  revalidatePath("/", "layout");
  return { success: true };
}

