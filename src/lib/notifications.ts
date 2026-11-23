import { prisma } from "@/lib/prisma";

const DEFAULT_COOLDOWN_MS = 1000 * 60 * 15; // 15 minutes

/**
 * Deduplicates teacher-facing notifications for repeatable student actions
 * (request advisor, invite expert, submit/edit defense request, submit deliverable).
 *
 * - If an unread matching notification exists -> updates it in place (badge count stays 1).
 * - If a read matching notification exists within `cooldownMs` -> updates its text in place
 *   without creating a new row or re-triggering unread spam.
 * - Otherwise -> creates a single fresh unread notification.
 */
export async function upsertDedupedNotification(params: {
  userId: string;
  title: string;
  message: string;
  link: string;
  matchKey: string;
  eventTag?: string;
  cooldownMs?: number;
}) {
  const {
    userId,
    title,
    message,
    link,
    matchKey,
    eventTag,
    cooldownMs = DEFAULT_COOLDOWN_MS,
  } = params;

  const baseWhere = {
    userId,
    link,
    ...(matchKey ? { message: { contains: matchKey } } : {}),
    ...(eventTag ? { title: { contains: eventTag } } : {}),
  };

  const existingUnread = matchKey
    ? await prisma.notification.findFirst({
        where: { ...baseWhere, isRead: false },
        orderBy: { createdAt: "desc" },
      })
    : null;

  if (existingUnread) {
    await prisma.notification.update({
      where: { id: existingUnread.id },
      data: {
        title,
        message,
        createdAt: new Date(),
      },
    });
    return;
  }

  if (matchKey && cooldownMs > 0) {
    const cutoff = new Date(Date.now() - cooldownMs);
    const recentRead = await prisma.notification.findFirst({
      where: {
        ...baseWhere,
        isRead: true,
        createdAt: { gte: cutoff },
      },
      orderBy: { createdAt: "desc" },
    });

    if (recentRead) {
      await prisma.notification.update({
        where: { id: recentRead.id },
        data: {
          title,
          message,
        },
      });
      return;
    }
  }

  await prisma.notification.create({
    data: {
      userId,
      title,
      message,
      link,
    },
  });
}

/**
 * Removes pending unread notifications when a student cancels or recalls a request
 * so teachers do not accumulate stale notifications for cancelled actions.
 */
export async function clearUnreadNotifications(params: {
  userId?: string | null;
  link: string;
  matchKey: string;
  eventTag?: string;
}) {
  const { userId, link, matchKey, eventTag } = params;
  if (!userId || !matchKey) return;

  await prisma.notification.deleteMany({
    where: {
      userId,
      isRead: false,
      link,
      message: { contains: matchKey },
      ...(eventTag ? { title: { contains: eventTag } } : {}),
    },
  });
}
