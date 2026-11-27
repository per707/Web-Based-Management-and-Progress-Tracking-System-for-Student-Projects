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
      advisedGroups: {
        where: { isLocked: true },
        select: {
          id: true,
          projectCode: true,
          titleTh: true,
          status: true,
          isLocked: true,
        },
      },
    },
    orderBy: { name: "asc" },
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
