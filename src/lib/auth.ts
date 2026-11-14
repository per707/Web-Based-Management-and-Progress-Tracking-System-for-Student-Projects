import { cookies } from "next/headers";
import { prisma } from "./prisma";

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("session_user_id")?.value;

  let activeUserId = userId;

  if (!activeUserId) {
    // Default to the first student for seamless first visit demo
    const defaultUser = await prisma.user.findFirst({
      where: { username: "65010001" },
    });
    activeUserId = defaultUser?.id;
  }

  if (!activeUserId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: activeUserId },
    include: {
      groupMemberships: {
        where: { status: "ACCEPTED" },
        include: {
          group: {
            include: {
              advisor: true,
              members: {
                include: {
                  user: true,
                },
              },
              topicDefense: true,
            },
          },
        },
      },
      advisedGroups: {
        where: { isLocked: true },
        include: {
          members: {
            include: {
              user: true,
            },
          },
          topicDefense: true,
        },
      },
    },
  });

  return user;
}

export async function getDemoUsers() {
  return await prisma.user.findMany({
    orderBy: [
      { role: "asc" },
      { username: "asc" },
    ],
  });
}

