import { getCurrentUser } from "@/lib/auth";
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
          members: { include: { user: true } },
          topicDefense: true,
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
          members: { include: { user: true } },
          topicDefense: true,
        },
      });
    }
  }

  // All groups eligible for defense (have an accepted advisor)
  const eligibleGroups = await prisma.projectGroup.findMany({
    where: {
      advisorId: { not: null },
      isLocked: true,
    },
    include: {
      advisor: true,
      members: { include: { user: true } },
      topicDefense: true,
    },
    orderBy: [{ projectCode: "asc" }, { createdAt: "desc" }],
  });

  // Recent announcements / exam schedule highlights
  const examAnnouncements = await prisma.announcement.findMany({
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 3,
  });

  const examSchedules = await prisma.examSchedule.findMany({
    orderBy: { examDate: "asc" },
    take: 3,
  });

  return (
    <DefenseClientView
      user={user}
      group={activeGroup}
      eligibleGroups={eligibleGroups}
      examAnnouncements={examAnnouncements}
      examSchedules={examSchedules}
    />
  );
}
