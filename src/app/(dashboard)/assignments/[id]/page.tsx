import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AssignmentDetailClient } from "@/components/AssignmentDetailClient";

export default async function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const isAdmin = isSuperAdmin(user);
  if (user.role === "ADVISOR" && !isAdmin) {
    redirect("/dashboard");
  }

  const { id } = await params;

  const assignment = await prisma.courseAssignment.findUnique({
    where: { id },
    include: {
      track: {
        select: {
          id: true,
          level: true,
          majorName: true,
          instructorId: true,
        },
      },
      slots: {
        orderBy: { sequence: "asc" },
      },
    },
  });

  if (!assignment) {
    notFound();
  }

  if (user.role === "STUDENT") {
    const activeGroup = user.groupMemberships[0]?.group || null;
    if (!activeGroup || activeGroup.trackId !== assignment.trackId) {
      redirect("/assignments");
    }

    const isDefensePassed = activeGroup.topicDefense?.status === "PASSED";
    const mySub = isDefensePassed
      ? await prisma.assignmentSubmission.findUnique({
          where: {
            assignmentId_groupId: {
              assignmentId: assignment.id,
              groupId: activeGroup.id,
            },
          },
          include: {
            submittedBy: { select: { name: true } },
            reviewedBy: { select: { name: true } },
            items: true,
          },
        })
      : null;

    return (
      <AssignmentDetailClient
        userRole={user.role}
        isAdmin={false}
        isDefensePassed={isDefensePassed}
        studentGroupId={activeGroup.id}
        assignment={{
          id: assignment.id,
          title: assignment.title,
          description: assignment.description,
          dueDate: assignment.dueDate,
          trackLevel: assignment.track.level,
          trackMajorName: assignment.track.majorName,
          slots: assignment.slots,
        }}
        mySubmission={
          mySub
            ? {
                id: mySub.id,
                status: mySub.status,
                submittedAt: mySub.submittedAt,
                submittedByName: mySub.submittedBy?.name || null,
                reviewedAt: mySub.reviewedAt,
                reviewedByName: mySub.reviewedBy?.name || null,
                reviewComment: mySub.reviewComment,
                items: mySub.items,
              }
            : null
        }
      />
    );
  }

  // INSTRUCTOR or ADMIN
  if (!isAdmin && assignment.track.instructorId !== user.id) {
    redirect("/assignments");
  }

  const [eligibleGroups, submissions] = await Promise.all([
    prisma.projectGroup.findMany({
      where: {
        trackId: assignment.trackId,
        topicDefense: { status: "PASSED" },
      },
      select: {
        id: true,
        projectCode: true,
        titleTh: true,
        members: {
          where: { status: "ACCEPTED" },
          select: {
            user: { select: { name: true } },
          },
        },
      },
      orderBy: [{ projectCode: "asc" }, { createdAt: "asc" }],
    }),
    prisma.assignmentSubmission.findMany({
      where: { assignmentId: assignment.id },
      include: {
        submittedBy: { select: { name: true } },
        reviewedBy: { select: { name: true } },
        items: true,
      },
    }),
  ]);

  const submissionByGroup = new Map(submissions.map((s) => [s.groupId, s]));
  const groupRows = eligibleGroups.map((g) => {
    const sub = submissionByGroup.get(g.id);
    return {
      groupId: g.id,
      projectCode: g.projectCode,
      titleTh: g.titleTh,
      memberNames: g.members.map((m) => m.user.name),
      submission: sub
        ? {
            id: sub.id,
            status: sub.status,
            submittedAt: sub.submittedAt,
            submittedByName: sub.submittedBy?.name || null,
            reviewedAt: sub.reviewedAt,
            reviewedByName: sub.reviewedBy?.name || null,
            reviewComment: sub.reviewComment,
            items: sub.items,
          }
        : null,
    };
  });

  return (
    <AssignmentDetailClient
      userRole={user.role}
      isAdmin={isAdmin}
      isDefensePassed={true}
      assignment={{
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        dueDate: assignment.dueDate,
        trackLevel: assignment.track.level,
        trackMajorName: assignment.track.majorName,
        slots: assignment.slots,
      }}
      groupRows={groupRows}
    />
  );
}
