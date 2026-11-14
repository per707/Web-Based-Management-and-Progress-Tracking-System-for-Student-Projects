import { getCurrentUser, getDemoUsers } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { evaluateTaskAvailability, TaskStatusInfo } from "@/lib/workflow";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const demoUsers = await getDemoUsers();

  // Load all task categories with tasks
  const taskCategories = await prisma.taskCategory.findMany({
    orderBy: { sequence: "asc" },
    include: {
      tasks: {
        orderBy: { sequence: "asc" },
        include: { prerequisiteTask: true },
      },
    },
  });

  // Determine current group for user
  let activeGroup: any = null;
  if (user?.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user?.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  } else {
    // For instructor/admin, default to group 1 for preview context
    activeGroup = await prisma.projectGroup.findFirst({
      include: {
        advisor: true,
        members: { include: { user: true } },
        topicDefense: true,
      },
    });
  }

  // Fetch all submissions for active group to evaluate unlocks
  const allSubmissions = activeGroup
    ? await prisma.submission.findMany({
      where: { groupId: activeGroup.id },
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

  // Count pending items for review queues (Admin does NOT review)
  let tier1Pending = 0;
  let tier2Pending = 0;
  if (user?.role === "ADVISOR") {
    tier1Pending = await prisma.submission.count({
      where: {
        status: "SUBMITTED_TIER1",
        group: { advisorId: user.id },
      },
    });
  }
  if (user?.role === "INSTRUCTOR") {
    tier2Pending = await prisma.submission.count({
      where: { status: "SUBMITTED_TIER2" },
    });
  }

  // Load notifications for current user (prioritize unread first)
  const notifications = user
    ? await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
      take: 15,
    })
    : [];

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <Header currentUser={user} demoUsers={demoUsers} notifications={notifications} />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          currentUser={user}
          userRole={user?.role || "STUDENT"}
          group={activeGroup}
          taskCategories={taskCategories}
          taskStatuses={taskStatuses}
          reviewCounts={{ tier1Pending, tier2Pending }}
        />
        <main className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 overflow-x-hidden">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

