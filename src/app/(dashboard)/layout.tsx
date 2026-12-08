import { getCurrentUser, getDemoUsers } from "@/lib/auth";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCachedTaskCategories } from "@/lib/masterData";
import { DashboardShell } from "@/components/DashboardShell";
import { AutoRefreshListener } from "@/components/AutoRefreshListener";
import { evaluateTaskAvailability, TaskStatusInfo } from "@/lib/workflow";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const studentOrAdvisorGroup =
    user.role === "STUDENT"
      ? user.groupMemberships[0]?.group || null
      : user.role === "ADVISOR"
      ? user.advisedGroups[0] || null
      : null;

  // Fire independent queries concurrently with Promise.all to eliminate sequential network waterfalls
  const [
    demoUsers,
    taskCategories,
    notifications,
    pendingCount,
    advisorRequestsPending,
    expertInvitesPending,
    instructorDefensePending,
    deptHeadPending,
    assignmentsPending,
    previewGroup,
    allSubmissions,
  ] = await Promise.all([
    getDemoUsers(),
    getCachedTaskCategories(),
    user.role === "STUDENT"
      ? prisma.notification.findMany({
          where: { userId: user.id },
          orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
          take: 15,
        })
      : Promise.resolve([]),
    user.role === "ADVISOR"
      ? prisma.submission.count({
          where: {
            status: "SUBMITTED_TIER1",
            group: { advisorId: user.id },
          },
        })
      : user.role === "INSTRUCTOR"
      ? prisma.submission.count({
          where: {
            status: "SUBMITTED_TIER2",
            group: { track: { instructorId: user.id } },
          },
        })
      : Promise.resolve(0),
    user.role === "ADVISOR"
      ? prisma.projectGroup.count({
          where: { advisorId: user.id, status: "PENDING_ADVISOR" },
        })
      : Promise.resolve(0),
    user.role === "ADVISOR"
      ? prisma.topicDefense.count({
          where: {
            OR: [
              {
                expertId: user.id,
                expertStatus: "PENDING",
                status: { notIn: ["PASSED", "CONDITIONAL_PASSED", "IN_PROGRESS"] },
              },
              {
                status: "IN_PROGRESS",
                OR: [
                  { group: { advisorId: user.id } },
                  { expertId: user.id, expertStatus: "ACCEPTED" },
                ],
              },
              {
                status: "CONDITIONAL_PASSED",
                conditionCleared: false,
                OR: [{ conditionFile: { not: null } }, { conditionLink: { not: null } }],
                group: { advisorId: user.id },
                advisorClearedAt: null,
                AND: [
                  {
                    OR: [
                      { requireAdvisorClearance: true },
                      {
                        requireAdvisorClearance: false,
                        requireExpertClearance: false,
                        requireInstructorClearance: false,
                      },
                    ],
                  },
                ],
              },
              {
                status: "CONDITIONAL_PASSED",
                conditionCleared: false,
                OR: [{ conditionFile: { not: null } }, { conditionLink: { not: null } }],
                expertId: user.id,
                requireExpertClearance: true,
                expertClearedAt: null,
              },
            ],
          },
        })
      : Promise.resolve(0),
    user.role === "INSTRUCTOR"
      ? prisma.topicDefense.count({
          where: {
            group: { track: { instructorId: user.id } },
            OR: [
              { tk1Status: "PENDING_INSTRUCTOR" },
              {
                tk1Status: "APPROVED",
                status: { in: ["INSTRUCTOR_REQUESTED", "IN_PROGRESS"] },
              },
              {
                status: "CONDITIONAL_PASSED",
                conditionCleared: false,
                OR: [{ conditionFile: { not: null } }, { conditionLink: { not: null } }],
                requireInstructorClearance: true,
                instructorClearedAt: null,
              },
            ],
          },
        })
      : Promise.resolve(0),
    isDepartmentHeadUser(user) || isSuperAdmin(user)
      ? prisma.topicDefense.count({
          where: { tk1Status: "PENDING_DEPT_HEAD" },
        })
      : Promise.resolve(0),
    user.role === "INSTRUCTOR"
      ? prisma.assignmentSubmission.count({
          where: {
            status: "SUBMITTED",
            assignment: { track: { instructorId: user.id } },
          },
        })
      : user.role === "STUDENT" &&
        studentOrAdvisorGroup?.trackId &&
        studentOrAdvisorGroup?.topicDefense?.status === "PASSED"
      ? prisma.courseAssignment.count({
          where: {
            trackId: studentOrAdvisorGroup.trackId,
            submissions: {
              none: {
                groupId: studentOrAdvisorGroup.id,
                status: { in: ["SUBMITTED", "APPROVED"] },
              },
            },
          },
        })
      : Promise.resolve(0),
    user.role === "INSTRUCTOR" || user.role === "ADMIN"
      ? prisma.projectGroup.findFirst({
          where:
            user.role === "INSTRUCTOR"
              ? { track: { instructorId: user.id } }
              : undefined,
          select: {
            id: true,
            isLocked: true,
            topicDefense: { select: { status: true, tk1Status: true } },
            track: { select: { totalWeeks: true } },
          },
        })
      : Promise.resolve(null),
    studentOrAdvisorGroup
      ? prisma.submission.findMany({
          where: { groupId: studentOrAdvisorGroup.id },
          select: {
            taskId: true,
            status: true,
            groupId: true,
            weekNumber: true,
          },
        })
      : Promise.resolve([]),
  ]);

  // Determine current group for user
  const activeGroup: any = studentOrAdvisorGroup ?? previewGroup;

  // Pre-calculate status for each task
  const taskStatuses: Record<string, TaskStatusInfo> = {};
  for (const cat of taskCategories) {
    for (const t of cat.tasks) {
      taskStatuses[t.code] = evaluateTaskAvailability({
        task: t,
        group: activeGroup,
        allSubmissions,
      });
    }
  }

  const tier1Pending = user.role === "ADVISOR" ? pendingCount : 0;
  const tier2Pending = user.role === "INSTRUCTOR" ? pendingCount : 0;

  const chaptersTasks =
    taskCategories.find((c) => c.code === "CHAPTERS")?.tasks ?? [];
  const tk2TaskId =
    taskCategories.flatMap((c) => c.tasks).find((t) => t.code === "TK2")?.id ||
    null;

  const chaptersSummary = {
    approved: chaptersTasks.filter((t) =>
      allSubmissions.some(
        (s) => s.taskId === t.id && s.weekNumber === 0 && s.status === "APPROVED"
      )
    ).length,
    total: chaptersTasks.length || 5,
    needsRevision: chaptersTasks.filter((t) =>
      allSubmissions.some(
        (s) =>
          s.taskId === t.id &&
          s.weekNumber === 0 &&
          (s.status === "CHANGES_REQUESTED_TIER1" ||
            s.status === "CHANGES_REQUESTED_TIER2")
      )
    ).length,
  };

  const tk2Subs = tk2TaskId
    ? allSubmissions.filter((s) => s.taskId === tk2TaskId && s.weekNumber > 0)
    : [];
  const tk2Summary = {
    approved: tk2Subs.filter((s) => s.status === "APPROVED").length,
    total:
      activeGroup?.track?.totalWeeks || (user.programLevel === "PVS" ? 15 : 18),
    needsRevision: tk2Subs.filter(
      (s) =>
        s.status === "CHANGES_REQUESTED_TIER1" ||
        s.status === "CHANGES_REQUESTED_TIER2"
    ).length,
  };

  return (
    <DashboardShell
      currentUser={user}
      demoUsers={demoUsers}
      notifications={notifications}
      userRole={user?.role || "STUDENT"}
      group={activeGroup}
      taskCategories={taskCategories}
      taskStatuses={taskStatuses}
      reviewCounts={{ tier1Pending, tier2Pending }}
      badgeCounts={{
        tier1Pending,
        tier2Pending,
        advisorRequestsPending,
        expertInvitesPending,
        instructorDefensePending,
        deptHeadPending,
        assignmentsPending,
        chaptersSummary,
        tk2Summary,
      }}
    >
      <AutoRefreshListener />
      <div className="max-w-6xl mx-auto">{children}</div>
    </DashboardShell>
  );
}

