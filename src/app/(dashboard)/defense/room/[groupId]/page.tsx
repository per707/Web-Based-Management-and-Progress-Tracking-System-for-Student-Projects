import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isDepartmentHeadUser, isGroupInstructor, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DefenseRoomClient } from "@/components/DefenseRoomClient";

export default async function DefenseRoomPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { groupId } = await params;

  const group = await prisma.projectGroup.findUnique({
    where: { id: groupId },
    include: {
      advisor: { select: { id: true, name: true, email: true } },
      track: {
        select: {
          id: true,
          code: true,
          level: true,
          majorName: true,
          instructorId: true,
          instructor: { select: { id: true, name: true, isDepartmentHead: true } },
        },
      },
      members: {
        where: { status: "ACCEPTED" },
        select: {
          userId: true,
          roleInGroup: true,
          user: { select: { id: true, name: true, studentCode: true } },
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
              updatedAt: true,
              reviewer: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  if (!group || !group.topicDefense) {
    redirect("/defense");
  }

  const isMember = group.members.some((m) => m.userId === user.id);
  const isAdvisor = group.advisorId === user.id;
  const isExpert =
    group.topicDefense.expertId === user.id &&
    group.topicDefense.expertStatus !== "REJECTED" &&
    group.topicDefense.expertStatus !== "NONE";
  const isTrackInst = isGroupInstructor(user, group);
  const isAdmin = isSuperAdmin(user);
  const isDeptHead = isDepartmentHeadUser(user);

  if (!isMember && !isAdvisor && !isExpert && !isTrackInst && !isAdmin && !isDeptHead) {
    redirect("/defense");
  }

  // Note: When a user holds multiple committee roles (rare or ADMIN), prioritize INSTRUCTOR -> ADVISOR -> EXPERT
  let myRoleSlot: "ADVISOR" | "EXPERT" | "INSTRUCTOR" | null = null;
  if (isTrackInst || isAdmin) {
    myRoleSlot = "INSTRUCTOR";
  } else if (isAdvisor) {
    myRoleSlot = "ADVISOR";
  } else if (isExpert) {
    myRoleSlot = "EXPERT";
  }

  const canGrade = isTrackInst || isAdmin;

  return (
    <DefenseRoomClient
      user={{ id: user.id, name: user.name, role: user.role }}
      group={group}
      myRoleSlot={myRoleSlot}
      canGrade={canGrade}
      canReviewRoles={{
        advisor: isAdvisor || isAdmin,
        expert: isExpert || isAdmin,
        instructor: isTrackInst || isAdmin,
      }}
    />
  );
}
