import { cookies } from "next/headers";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  LEGACY_COOKIE_NAME,
  computePasswordVersion,
  isMatchingPasswordVersion,
  verifySessionToken,
} from "./session";

const USER_BASE_SELECT = {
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
  avatarUrl: true,
  phone: true,
  lineId: true,
  isDepartmentHead: true,
  isAdmin: true,
  programLevel: true,
  majorCode: true,
  entryYear: true,
  classroom: true,
  enrolledTrackId: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function resolveActiveSessionFromCookies(): Promise<{
  userId: string;
  passwordVersion: string | null;
} | null> {
  const cookieStore = await cookies();

  // 1. Verify cryptographically signed session token
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const verified = verifySessionToken(sessionToken);
  if (verified) {
    return verified;
  }

  // 2. Dev-only fallback for legacy plain-text cookie during rollout
  if (process.env.NODE_ENV !== "production") {
    const legacyUserId = cookieStore.get(LEGACY_COOKIE_NAME)?.value;
    if (legacyUserId) {
      return { userId: legacyUserId, passwordVersion: null };
    }
  }

  return null;
}

/**
 * Lightweight per-request user lookup without heavy nested group/track joins.
 * Use this in actions and API routes that only need the authenticated user's identity and role flags.
 */
export const getSessionUser = cache(async () => {
  const session = await resolveActiveSessionFromCookies();
  if (!session) {
    return null;
  }

  const row = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      ...USER_BASE_SELECT,
      password: true,
    },
  });

  if (!row) {
    return null;
  }

  const { password: passwordHash, ...safeUser } = row;

  if (
    session.passwordVersion !== null &&
    !isMatchingPasswordVersion(
      computePasswordVersion(passwordHash),
      session.passwordVersion
    )
  ) {
    return null;
  }

  return safeUser;
});

/**
 * Deduplicated per-request getCurrentUser
 * Using React.cache ensures that within a single render pass (layout + page + components),
 * role-scoped relations are queried at most once per request.
 */
export const getCurrentUser = cache(async () => {
  const baseUser = await getSessionUser();
  if (!baseUser) {
    return null;
  }

  const [groupMemberships, advisedGroups, instructedTracks, enrolledTrack] = await Promise.all([
    baseUser.role === "STUDENT"
      ? prisma.groupMember.findMany({
          where: { userId: baseUser.id, status: "ACCEPTED" },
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
        })
      : Promise.resolve([]),
    baseUser.role === "ADVISOR"
      ? prisma.projectGroup.findMany({
          where: { advisorId: baseUser.id, isLocked: true },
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
        })
      : Promise.resolve([]),
    baseUser.role === "INSTRUCTOR"
      ? prisma.courseTrack.findMany({
          where: { instructorId: baseUser.id, term: { isActive: true } },
          include: { term: true },
        })
      : Promise.resolve([]),
    baseUser.role === "STUDENT" && baseUser.enrolledTrackId
      ? prisma.courseTrack.findUnique({
          where: { id: baseUser.enrolledTrackId },
          select: {
            id: true,
            code: true,
            level: true,
            majorName: true,
            termId: true,
            term: {
              select: {
                id: true,
                academicYear: true,
                semester: true,
                isActive: true,
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  return {
    ...baseUser,
    groupMemberships,
    advisedGroups,
    instructedTracks,
    enrolledTrack,
  };
});

export function isDemoAuthEnabled(): boolean {
  if (process.env.ENABLE_DEMO_AUTH === "false") return false;
  if (process.env.ENABLE_DEMO_AUTH === "true") return true;
  return process.env.NODE_ENV !== "production";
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
    take: 60,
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

