import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getActiveTermWithTracks } from "@/lib/academic";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { AssignmentsHubClient } from "@/components/AssignmentsHubClient";

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ trackId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (user.role === "ADVISOR" && !isSuperAdmin(user)) {
    redirect("/dashboard");
  }

  const isAdmin = isSuperAdmin(user);
  const resolvedParams = searchParams ? await searchParams : {};

  if (user.role === "STUDENT") {
    const activeGroup = user.groupMemberships[0]?.group || null;
    const isDefensePassed = activeGroup?.topicDefense?.status === "PASSED";
    const trackId = activeGroup?.trackId || "";

    const assignments =
      isDefensePassed && trackId
        ? await prisma.courseAssignment.findMany({
            where: { trackId },
            include: {
              createdBy: { select: { name: true } },
              slots: { orderBy: { sequence: "asc" } },
              submissions: {
                where: { groupId: activeGroup.id },
                select: {
                  id: true,
                  status: true,
                  submittedAt: true,
                  reviewComment: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          })
        : [];

    return (
      <AssignmentsHubClient
        userRole={user.role}
        isAdmin={false}
        isDefensePassed={isDefensePassed}
        tracks={
          activeGroup?.track
            ? [
                {
                  id: activeGroup.track.id,
                  code: activeGroup.track.code,
                  level: activeGroup.track.level,
                  majorName: activeGroup.track.majorName,
                },
              ]
            : []
        }
        selectedTrackId={trackId}
        assignments={assignments.map((a) => ({
          id: a.id,
          trackId: a.trackId,
          title: a.title,
          description: a.description,
          dueDate: a.dueDate,
          createdAt: a.createdAt,
          createdByName: a.createdBy?.name || null,
          slots: a.slots,
          mySubmission: a.submissions[0] || null,
        }))}
      />
    );
  }

  // INSTRUCTOR or ADMIN
  const activeTerm = await getActiveTermWithTracks();
  const allTracks = activeTerm?.tracks ?? [];
  const visibleTracks = isAdmin
    ? allTracks
    : allTracks.filter((t) => t.instructorId === user.id);

  if (visibleTracks.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-ink-muted bg-surface border border-hairline rounded-3xl">
        ยังไม่มีสาขาวิชาที่ผูกไว้กับบัญชีของท่านในภาคเรียนปัจจุบัน
      </div>
    );
  }

  const selectedTrack =
    visibleTracks.find((t) => t.id === resolvedParams?.trackId) || visibleTracks[0];

  const [eligibleGroupCount, rawAssignments] = await Promise.all([
    prisma.projectGroup.count({
      where: {
        trackId: selectedTrack.id,
        topicDefense: { status: "PASSED" },
      },
    }),
    prisma.courseAssignment.findMany({
      where: { trackId: selectedTrack.id },
      include: {
        createdBy: { select: { name: true } },
        slots: { orderBy: { sequence: "asc" } },
        submissions: {
          where: {
            group: {
              trackId: selectedTrack.id,
              topicDefense: { status: "PASSED" },
            },
          },
          select: { status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const formattedAssignments = rawAssignments.map((a) => {
    const approvedCount = a.submissions.filter((s) => s.status === "APPROVED").length;
    const pendingCount = a.submissions.filter((s) => s.status === "SUBMITTED").length;
    const changesCount = a.submissions.filter((s) => s.status === "CHANGES_REQUESTED").length;
    const notSubmittedCount = Math.max(
      0,
      eligibleGroupCount - approvedCount - pendingCount - changesCount
    );
    return {
      id: a.id,
      trackId: a.trackId,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate,
      createdAt: a.createdAt,
      createdByName: a.createdBy?.name || null,
      slots: a.slots,
      stats: {
        eligibleGroups: eligibleGroupCount,
        approvedCount,
        pendingCount,
        changesCount,
        notSubmittedCount,
      },
    };
  });

  return (
    <AssignmentsHubClient
      userRole={user.role}
      isAdmin={isAdmin}
      isDefensePassed={true}
      tracks={visibleTracks.map((t) => ({
        id: t.id,
        code: t.code,
        level: t.level,
        majorName: t.majorName,
      }))}
      selectedTrackId={selectedTrack.id}
      assignments={formattedAssignments}
    />
  );
}
