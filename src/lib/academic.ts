import { prisma } from "@/lib/prisma";

/**
 * Fetches the currently active AcademicTerm along with all of its CourseTracks
 * ordered by level (PVC then PVS) and code. Falls back to the newest term.
 */
export async function getActiveTermWithTracks() {
  let term = await prisma.academicTerm.findFirst({
    where: { isActive: true },
    include: {
      tracks: {
        orderBy: [{ level: "asc" }, { code: "asc" }],
        include: {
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
  });

  if (!term) {
    term = await prisma.academicTerm.findFirst({
      orderBy: [{ academicYear: "desc" }, { semester: "desc" }],
      include: {
        tracks: {
          orderBy: [{ level: "asc" }, { code: "asc" }],
          include: {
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
    });
  }

  return term;
}

/**
 * Returns the Set of all User IDs assigned as course instructor on ANY track
 * in the currently active AcademicTerm (both ปวช. and all ปวส. tracks).
 *
 * Business Rule: Any active course instructor across any level/major CANNOT serve
 * as an advisor or invited defense expert for any group.
 */
export async function getActiveTermInstructorIds(): Promise<Set<string>> {
  const activeTerm = await prisma.academicTerm.findFirst({
    where: { isActive: true },
    select: {
      tracks: {
        where: { instructorId: { not: null } },
        select: { instructorId: true },
      },
    },
  });

  const ids = new Set<string>();
  for (const track of activeTerm?.tracks ?? []) {
    if (track.instructorId) {
      ids.add(track.instructorId);
    }
  }
  return ids;
}

/**
 * Fetches teachers eligible to serve as Advisor or Defense Expert.
 * Strictly excludes any user with role INSTRUCTOR, isAdmin = true, or assigned
 * to any CourseTrack in the active term (both ปวช. and ปวส.).
 */
export async function getEligibleAdvisorsAndExperts() {
  const activeInstructorIds = await getActiveTermInstructorIds();
  const excludeIds = Array.from(activeInstructorIds);

  return prisma.user.findMany({
    where: {
      role: "ADVISOR",
      isAdmin: false,
      ...(excludeIds.length > 0 ? { id: { notIn: excludeIds } } : {}),
    },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      email: true,
      department: true,
      expertise: true,
      bio: true,
      isDepartmentHead: true,
      isAdmin: true,
      _count: {
        select: {
          advisedGroups: {
            where: {
              isLocked: true,
              term: { isActive: true },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
}

/**
 * Computes approved chapter count and submitted TK2 week count in a single SQL GROUP BY
 * query instead of fetching full Submission rows for every group in project directories.
 */
export async function enrichProjectsWithSubmissionCounts<T extends { id: string }>(
  projects: T[]
): Promise<Array<T & { approvedChaptersCount: number; submittedTk2Count: number }>> {
  if (projects.length === 0) return [];

  const groupIds = projects.map((p) => p.id);
  const rows = await prisma.$queryRaw<
    Array<{
      groupId: string;
      approvedChaptersCount: number;
      submittedTk2Count: number;
    }>
  >`
    SELECT
      s."groupId" AS "groupId",
      COUNT(*) FILTER (
        WHERE s."status" = 'APPROVED' AND s."weekNumber" = 0 AND dt."code" LIKE 'CH%'
      )::int AS "approvedChaptersCount",
      COUNT(*) FILTER (
        WHERE s."weekNumber" > 0 AND s."status" <> 'DRAFT'
      )::int AS "submittedTk2Count"
    FROM "Submission" s
    LEFT JOIN "DeliverableTask" dt ON dt."id" = s."taskId"
    WHERE s."groupId" = ANY(${groupIds}::text[])
    GROUP BY s."groupId"
  `;

  const countsMap = new Map(rows.map((r) => [r.groupId, r]));
  return projects.map((p) => {
    const counts = countsMap.get(p.id);
    return {
      ...p,
      approvedChaptersCount: counts?.approvedChaptersCount ?? 0,
      submittedTk2Count: counts?.submittedTk2Count ?? 0,
    };
  });
}

/**
 * Resolves the appropriate AcademicTerm + CourseTrack for a student based on
 * their programLevel ("PVC" | "PVS") and majorCode.
 */
export async function resolveTrackForStudent(student: {
  programLevel?: string | null;
  majorCode?: string | null;
}) {
  const activeTerm = await getActiveTermWithTracks();
  if (!activeTerm || activeTerm.tracks.length === 0) {
    return { term: activeTerm, track: null };
  }

  const byMajor = student.majorCode
    ? activeTerm.tracks.find((t) => t.code === student.majorCode)
    : undefined;
  const byLevel = student.programLevel
    ? activeTerm.tracks.find((t) => t.level === student.programLevel)
    : undefined;

  return {
    term: activeTerm,
    track: byMajor || byLevel || activeTerm.tracks[0],
  };
}
