import { getCurrentUser } from "@/lib/auth";
import { getEligibleAdvisorsAndExperts } from "@/lib/academic";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DefenseClientView } from "@/components/DefenseClientView";

export default async function DefensePage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const studentGroupId =
    user.role === "STUDENT" ? user.groupMemberships[0]?.groupId || null : null;

  // Scope eligible groups strictly by role:
  // - INSTRUCTOR (non-admin): groups in their own CourseTracks
  // - ADVISOR (non-admin): groups where they are Advisor OR invited/accepted Expert
  // - ADMIN: all locked groups
  const groupWhere: any = {
    advisorId: { not: null },
    isLocked: true,
  };
  if (user.role === "INSTRUCTOR" && !isSuperAdmin(user)) {
    groupWhere.track = { instructorId: user.id };
  } else if (user.role === "ADVISOR" && !isSuperAdmin(user)) {
    groupWhere.OR = [
      { advisorId: user.id },
      { topicDefense: { expertId: user.id } },
    ];
  }

  const [activeGroup, eligibleGroups, teachers, managedTracks, activeQueueDefenses] =
    await Promise.all([
      studentGroupId
        ? prisma.projectGroup.findUnique({
            where: { id: studentGroupId },
            include: {
              advisor: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  department: true,
                  expertise: true,
                },
              },
              track: {
                include: {
                  term: true,
                  instructor: { select: { id: true, name: true, isDepartmentHead: true } },
                },
              },
              members: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      studentCode: true,
                      programLevel: true,
                      majorCode: true,
                      email: true,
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
                      department: true,
                      expertise: true,
                    },
                  },
                  reviews: {
                    select: {
                      id: true,
                      role: true,
                      comment: true,
                      hasCondition: true,
                      conditionDetail: true,
                      clearedAt: true,
                      reviewer: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve(null),
      user.role === "STUDENT"
        ? Promise.resolve([])
        : prisma.projectGroup.findMany({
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
                  isTopicDefenseOpen: true,
                  isFinalDefenseOpen: true,
                  instructorId: true,
                  instructor: { select: { id: true, name: true, isDepartmentHead: true } },
                },
              },
              members: {
                where: { status: "ACCEPTED" },
                select: {
                  roleInGroup: true,
                  user: {
                    select: {
                      id: true,
                      name: true,
                      studentCode: true,
                      programLevel: true,
                      majorCode: true,
                    },
                  },
                },
              },
              topicDefense: {
                include: {
                  expert: { select: { id: true, name: true, email: true } },
                  reviews: {
                    select: {
                      id: true,
                      role: true,
                      comment: true,
                      hasCondition: true,
                      conditionDetail: true,
                      clearedAt: true,
                      reviewer: { select: { id: true, name: true } },
                    },
                  },
                },
              },
            },
            orderBy: [{ projectCode: "asc" }, { createdAt: "desc" }],
          }),
      getEligibleAdvisorsAndExperts(),
      user.role === "INSTRUCTOR" || isSuperAdmin(user)
        ? prisma.courseTrack.findMany({
            where: isSuperAdmin(user)
              ? { term: { isActive: true } }
              : { term: { isActive: true }, instructorId: user.id },
            select: {
              id: true,
              code: true,
              level: true,
              majorName: true,
              totalWeeks: true,
              isTopicDefenseOpen: true,
              isFinalDefenseOpen: true,
              instructorId: true,
            },
            orderBy: { code: "asc" },
          })
        : Promise.resolve([]),
      prisma.topicDefense.findMany({
        where: {
          status: { in: ["SCHEDULED", "IN_PROGRESS", "INSTRUCTOR_REQUESTED"] },
          group: { term: { isActive: true } },
        },
        select: {
          groupId: true,
          status: true,
          scheduledDate: true,
          expertId: true,
          expertStatus: true,
          group: {
            select: {
              advisorId: true,
              track: { select: { instructorId: true } },
            },
          },
        },
      }),
    ]);

  // 1. Active defense appointment counts per teacher (shown ONLY in Expert Directory modal)
  const expertActiveQueueCounts: Record<string, number> = {};
  for (const d of activeQueueDefenses) {
    if (d.group.advisorId) {
      expertActiveQueueCounts[d.group.advisorId] =
        (expertActiveQueueCounts[d.group.advisorId] || 0) + 1;
    }
    if (d.expertStatus === "ACCEPTED" && d.expertId) {
      expertActiveQueueCounts[d.expertId] =
        (expertActiveQueueCounts[d.expertId] || 0) + 1;
    }
  }

  // 2. Privacy-safe busy SCHEDULED slots for Student's 3 committee members (excludes other groups' names/codes)
  const committeeBusySlots: Array<{ scheduledDate: string; roleLabels: string[] }> = [];
  if (user.role === "STUDENT" && activeGroup) {
    const myAdvisorId = activeGroup.advisorId;
    const myExpertId = activeGroup.topicDefense?.expertId;
    const myInstructorId = activeGroup.track?.instructorId;
    const cutoffMs = Date.now() - 60 * 60 * 1000;

    for (const d of activeQueueDefenses) {
      if (
        (d.status !== "SCHEDULED" && d.status !== "IN_PROGRESS") ||
        !d.scheduledDate ||
        d.groupId === activeGroup.id
      ) {
        continue;
      }
      if (d.scheduledDate.getTime() < cutoffMs) continue;

      const slotTeacherIds = new Set<string>();
      if (d.group.advisorId) slotTeacherIds.add(d.group.advisorId);
      if (d.expertStatus === "ACCEPTED" && d.expertId) slotTeacherIds.add(d.expertId);
      if (d.group.track?.instructorId) slotTeacherIds.add(d.group.track.instructorId);

      const roleLabels: string[] = [];
      if (myAdvisorId && slotTeacherIds.has(myAdvisorId)) roleLabels.push("อาจารย์ที่ปรึกษา");
      if (myExpertId && slotTeacherIds.has(myExpertId)) roleLabels.push("อาจารย์ผู้เชี่ยวชาญ");
      if (myInstructorId && slotTeacherIds.has(myInstructorId)) {
        roleLabels.push("อาจารย์ประจำวิชา");
      }

      if (roleLabels.length > 0) {
        committeeBusySlots.push({
          scheduledDate: d.scheduledDate.toISOString(),
          roleLabels,
        });
      }
    }

    committeeBusySlots.sort(
      (a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime()
    );
  }

  return (
    <DefenseClientView
      user={user}
      group={activeGroup}
      eligibleGroups={eligibleGroups}
      teachers={teachers}
      managedTracks={managedTracks}
      isDeptHead={isDepartmentHeadUser(user)}
      isAdmin={isSuperAdmin(user)}
      expertActiveQueueCounts={expertActiveQueueCounts}
      committeeBusySlots={committeeBusySlots}
    />
  );
}
