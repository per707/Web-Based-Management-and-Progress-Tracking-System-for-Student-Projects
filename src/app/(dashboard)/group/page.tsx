import { getCurrentUser } from "@/lib/auth";
import { getEligibleAdvisorsAndExperts } from "@/lib/academic";
import { prisma } from "@/lib/prisma";
import { GroupClientView } from "@/components/GroupClientView";
import { redirect } from "next/navigation";

export default async function GroupPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // If advisor visits group page, send them to their dedicated advisor requests page
  if (user.role === "ADVISOR") {
    redirect("/advisor/requests");
  }

  // Parallel fetch for group page data to eliminate sequential latency
  const [previewGroup, advisors, pendingInvitations] = await Promise.all([
    user.role === "STUDENT"
      ? Promise.resolve(null)
      : prisma.projectGroup.findFirst({
          include: {
            advisor: {
              select: {
                id: true,
                name: true,
                role: true,
                email: true,
                department: true,
                expertise: true,
                bio: true,
              },
            },
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    role: true,
                    studentCode: true,
                    programLevel: true,
                    majorCode: true,
                    email: true,
                    department: true,
                  },
                },
              },
            },
            topicDefense: true,
          },
        }),
    // Eligible advisors only (excludes active-term course instructors across PVC & PVS)
    getEligibleAdvisorsAndExperts(),
    // Pending invitations for this user (only from groups that are not locked)
    prisma.groupMember.findMany({
      where: {
        userId: user.id,
        status: "PENDING",
        group: {
          isLocked: false,
        },
      },
      include: {
        group: true,
      },
    }),
  ]);

  // Active group
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    const acceptedMembership = user.groupMemberships?.find((m: any) => m.status === "ACCEPTED");
    activeGroup = acceptedMembership?.group || null;
  } else {
    activeGroup = previewGroup;
  }

  return (
    <GroupClientView
      user={user}
      group={activeGroup}
      advisors={advisors}
      pendingInvitations={pendingInvitations}
    />
  );
}
