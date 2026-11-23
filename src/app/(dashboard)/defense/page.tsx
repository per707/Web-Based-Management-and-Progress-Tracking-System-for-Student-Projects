import { getCurrentUser } from "@/lib/auth";
import { getEligibleAdvisorsAndExperts } from "@/lib/academic";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DefenseClientView } from "@/components/DefenseClientView";

export default async function DefensePage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Active group for Student or Advisor
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    const studentMembership = user.groupMemberships[0];
    if (studentMembership?.groupId) {
      activeGroup = await prisma.projectGroup.findUnique({
        where: { id: studentMembership.groupId },
        include: {
          advisor: true,
          track: { include: { term: true, instructor: { select: { id: true, name: true, isDepartmentHead: true } } } },
          members: { include: { user: true } },
          topicDefense: {
            include: { expert: true },
          },
        },
      });
    }
  } else if (user.role === "ADVISOR") {
    const advisedGroup = user.advisedGroups[0];
    if (advisedGroup?.id) {
      activeGroup = await prisma.projectGroup.findUnique({
        where: { id: advisedGroup.id },
        include: {
          advisor: true,
          track: { include: { term: true, instructor: { select: { id: true, name: true, isDepartmentHead: true } } } },
          members: { include: { user: true } },
          topicDefense: {
            include: { expert: true },
          },
        },
      });
    }
  }

  // Scope eligible groups for non-admin Instructors to their own CourseTracks
  const groupWhere: any = {
    advisorId: { not: null },
    isLocked: true,
  };
  if (user.role === "INSTRUCTOR" && !isSuperAdmin(user)) {
    groupWhere.track = { instructorId: user.id };
  }

  // Fetch eligible groups, eligible experts, expert invitations, and advisor conditional checks in parallel
  const [eligibleGroups, teachers, expertInvitations, advisorConditionalGroups] = await Promise.all([
    prisma.projectGroup.findMany({
      where: groupWhere,
      include: {
        advisor: { select: { id: true, name: true, email: true } },
        track: {
          select: {
            id: true,
            code: true,
            level: true,
            majorName: true,
            totalWeeks: true,
            defenseSchedulingMode: true,
            instructorId: true,
            instructor: { select: { id: true, name: true, isDepartmentHead: true } },
          },
        },
        members: {
          select: {
            roleInGroup: true,
            user: { select: { id: true, name: true, studentCode: true, programLevel: true, majorCode: true } },
          },
        },
        topicDefense: {
          include: {
            expert: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: [{ projectCode: "asc" }, { createdAt: "desc" }],
    }),
    // Only non-instructor advisors can be invited as Defense Expert
    getEligibleAdvisorsAndExperts(),
    ["ADVISOR", "INSTRUCTOR", "ADMIN"].includes(user.role)
      ? prisma.topicDefense.findMany({
          where: {
            expertId: user.id,
          },
          include: {
            group: {
              include: {
                advisor: true,
                track: { select: { level: true, majorName: true } },
                members: { include: { user: true } },
              },
            },
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
    user.role === "ADVISOR"
      ? prisma.projectGroup.findMany({
          where: {
            advisorId: user.id,
            topicDefense: { status: "CONDITIONAL_PASSED" },
          },
          include: {
            track: { select: { level: true, majorName: true } },
            members: { include: { user: { select: { name: true, studentCode: true } } } },
            topicDefense: true,
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <DefenseClientView
      user={user}
      group={activeGroup}
      eligibleGroups={eligibleGroups}
      teachers={teachers}
      expertInvitations={expertInvitations}
      advisorConditionalGroups={advisorConditionalGroups}
      isDeptHead={isDepartmentHeadUser(user)}
      isAdmin={isSuperAdmin(user)}
    />
  );
}
