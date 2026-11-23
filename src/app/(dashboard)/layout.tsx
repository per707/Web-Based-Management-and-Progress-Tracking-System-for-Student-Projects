import { getCurrentUser, getDemoUsers } from "@/lib/auth";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCachedTaskCategories } from "@/lib/masterData";
import { DashboardShell } from "@/components/DashboardShell";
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
    previewGroup,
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
              { expertId: user.id, expertStatus: "PENDING" },
              {
                status: "CONDITIONAL_PASSED",
                conditionCleared: false,
                conditionFile: { not: null },
                group: { advisorId: user.id },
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
              { status: { in: ["READY_FOR_SCHEDULE", "INSTRUCTOR_REQUESTED"] } },
            ],
          },
        })
      : Promise.resolve(0),
    isDepartmentHeadUser(user) || isSuperAdmin(user)
      ? prisma.topicDefense.count({
          where: { tk1Status: "PENDING_DEPT_HEAD" },
        })
      : Promise.resolve(0),
    user.role === "INSTRUCTOR" || user.role === "ADMIN"
      ? prisma.projectGroup.findFirst({
          where:
            user.role === "INSTRUCTOR"
              ? { track: { instructorId: user.id } }
              : undefined,
          include: {
            advisor: true,
            members: { include: { user: true } },
            topicDefense: true,
            track: { include: { term: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  // Determine current group for user
  let activeGroup: any = null;
  if (user?.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user?.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  } else {
    activeGroup = previewGroup;
  }

  // Fetch all submissions for active group to evaluate unlocks (lean select)
  const allSubmissions = activeGroup
    ? await prisma.submission.findMany({
        where: { groupId: activeGroup.id },
        select: {
          taskId: true,
          status: true,
          groupId: true,
          weekNumber: true,
        },
      })
    : [];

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
      }}
    >
      <div className="max-w-6xl mx-auto">{children}</div>
    </DashboardShell>
  );
}

