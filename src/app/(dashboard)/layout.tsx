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

  // Fire independent queries concurrently with Promise.all to eliminate sequential network waterfalls
  const [demoUsers, taskCategories, notifications, pendingCount, previewGroup] = await Promise.all([
    getDemoUsers(),
    prisma.taskCategory.findMany({
      orderBy: { sequence: "asc" },
      include: {
        tasks: {
          orderBy: { sequence: "asc" },
          include: { prerequisiteTask: true },
        },
      },
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
      take: 15,
    }),
    user.role === "ADVISOR"
      ? prisma.submission.count({
          where: {
            status: "SUBMITTED_TIER1",
            group: { advisorId: user.id },
          },
        })
      : user.role === "INSTRUCTOR"
      ? prisma.submission.count({
          where: { status: "SUBMITTED_TIER2" },
        })
      : Promise.resolve(0),
    user.role === "INSTRUCTOR" || user.role === "ADMIN"
      ? prisma.projectGroup.findFirst({
          include: {
            advisor: true,
            members: { include: { user: true } },
            topicDefense: true,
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

  const tier1Pending = user.role === "ADVISOR" ? pendingCount : 0;
  const tier2Pending = user.role === "INSTRUCTOR" ? pendingCount : 0;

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

