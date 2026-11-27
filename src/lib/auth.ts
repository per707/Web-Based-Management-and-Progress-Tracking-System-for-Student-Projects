import { cookies } from "next/headers";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  LEGACY_COOKIE_NAME,
  verifySessionToken,
} from "./session";

/**
 * Deduplicated per-request getCurrentUser
 * Using React.cache ensures that within a single render pass (layout + page + components),
 * the heavy database query across the network to Singapore is only executed ONCE.
 */
export const getCurrentUser = cache(async () => {
  const cookieStore = await cookies();

  // 1. Verify cryptographically signed session token
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  let activeUserId = verifySessionToken(sessionToken);

  // 2. Dev-only fallback for legacy plain-text cookie during rollout
  if (!activeUserId && process.env.NODE_ENV !== "production") {
    const legacyUserId = cookieStore.get(LEGACY_COOKIE_NAME)?.value;
    if (legacyUserId) {
      activeUserId = legacyUserId;
    }
  }

  // 3. Return null if unauthenticated (strictly enforces route protection)
  if (!activeUserId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: activeUserId },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      email: true,
      department: true,
      studentCode: true,
      expertise: true,
      bio: true,
      savedSignatureUrl: true,
      isDepartmentHead: true,
      isAdmin: true,
      programLevel: true,
      majorCode: true,
      createdAt: true,
      updatedAt: true,
      groupMemberships: {
        where: { status: "ACCEPTED" },
        include: {
          group: {
            include: {
              advisor: {
                select: {
                  id: true,
                  name: true,
                  role: true,
                  email: true,
                  department: true,
                  expertise: true,
                  bio: true,
                },
              },
              members: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      role: true,
                      studentCode: true,
                      programLevel: true,
                      majorCode: true,
                      email: true,
                      department: true,
                    },
                  },
                },
              },
              topicDefense: {
                include: {
                  expert: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      expertise: true,
                    },
                  },
                },
              },
              track: {
                include: {
                  term: true,
                  instructor: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      isDepartmentHead: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      advisedGroups: {
        where: { isLocked: true },
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  role: true,
                  studentCode: true,
                  email: true,
                  department: true,
                },
              },
            },
          },
          topicDefense: true,
          track: {
            include: {
              term: true,
            },
          },
        },
      },
      instructedTracks: {
        where: { term: { isActive: true } },
        include: { term: true },
      },
    },
  });

  return user;
});

export function isDemoAuthEnabled(): boolean {
  if (process.env.ENABLE_DEMO_AUTH === "false") return false;
  return true;
}

async function queryDemoUsers() {
  return prisma.user.findMany({
    select: {
      id: true,
      name: true,
      role: true,
      username: true,
      studentCode: true,
      isDepartmentHead: true,
      isAdmin: true,
      programLevel: true,
      majorCode: true,
      instructedTracks: {
        where: { term: { isActive: true } },
        select: {
          code: true,
          level: true,
          majorName: true,
        },
      },
    },
    orderBy: [{ role: "asc" }, { username: "asc" }],
  });
}

const _cachedDemoUsers = unstable_cache(
  queryDemoUsers,
  ["demo-users-list-v3"],
  { revalidate: 300, tags: ["demo-users"] }
);

export async function getDemoUsers() {
  if (!isDemoAuthEnabled()) {
    return [];
  }
  if (process.env.NODE_ENV !== "production") {
    return queryDemoUsers();
  }
  try {
    return await _cachedDemoUsers();
  } catch {
    return queryDemoUsers();
  }
}

