import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Tk2ClientView } from "@/components/Tk2ClientView";
import { notFound } from "next/navigation";

export default async function Tk2Page() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Find TK2 task
  const tk2Task = await prisma.deliverableTask.findUnique({
    where: { code: "TK2" },
  });
  if (!tk2Task) return notFound();

  // Find all 18 weekly schedules
  const schedules = await prisma.weeklyTk2Schedule.findMany({
    orderBy: { weekNumber: "asc" },
  });

  // Find active group
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  } else {
    activeGroup = await prisma.projectGroup.findFirst({
      include: {
        advisor: true,
        members: { include: { user: true } },
        topicDefense: true,
      },
    });
  }

  // Find all submissions for TK2 across weeks
  const submissions = activeGroup
    ? await prisma.submission.findMany({
        where: {
          groupId: activeGroup.id,
          taskId: tk2Task.id,
          weekNumber: { gt: 0 },
        },
        include: {
          submittedBy: true,
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: { reviewer: true },
          },
        },
      })
    : [];

  const submissionsByWeek: Record<number, any> = {};
  for (const s of submissions) {
    if (s.weekNumber) {
      submissionsByWeek[s.weekNumber] = s;
    }
  }

  const isDefensePassed = activeGroup?.topicDefense?.status === "PASSED";

  return (
    <Tk2ClientView
      taskId={tk2Task.id}
      groupId={activeGroup?.id || ""}
      userRole={user.role}
      isDefensePassed={isDefensePassed}
      schedules={schedules}
      submissionsByWeek={submissionsByWeek}
    />
  );
}
