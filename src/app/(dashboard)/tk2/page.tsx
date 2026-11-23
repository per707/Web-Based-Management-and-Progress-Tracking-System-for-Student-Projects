import { getCurrentUser } from "@/lib/auth";
import { getActiveTermWithTracks } from "@/lib/academic";
import { getProgramLevelLabel, getMajorLabel } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { Tk2ClientView } from "@/components/Tk2ClientView";
import { notFound } from "next/navigation";

export default async function Tk2Page() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Find active group first to scope TK2 schedules to group's Track (18w PVC vs 15w PVS)
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  } else {
    const instructedTrackIds = user.instructedTracks?.map((t: any) => t.id) ?? [];
    activeGroup = await prisma.projectGroup.findFirst({
      where:
        user.role === "INSTRUCTOR" && instructedTrackIds.length > 0
          ? { trackId: { in: instructedTrackIds } }
          : undefined,
      include: {
        advisor: true,
        members: { include: { user: true } },
        topicDefense: true,
        track: { include: { term: true } },
      },
    });
  }

  let targetTrackId: string | undefined = activeGroup?.trackId || undefined;
  let totalWeeks = activeGroup?.track?.totalWeeks || (user.programLevel === "PVS" ? 15 : 18);
  let trackLabel = activeGroup?.track
    ? `${getProgramLevelLabel(activeGroup.track.level)} • ${activeGroup.track.majorName}`
    : user.programLevel
    ? `${getProgramLevelLabel(user.programLevel)} • ${getMajorLabel(user.majorCode)}`
    : "";

  if (!targetTrackId) {
    const activeTerm = await getActiveTermWithTracks();
    const matchedTrack =
      activeTerm?.tracks.find(
        (t) =>
          (user.majorCode && t.code === user.majorCode) ||
          (user.programLevel && t.level === user.programLevel)
      ) || activeTerm?.tracks[0];
    if (matchedTrack) {
      targetTrackId = matchedTrack.id;
      totalWeeks = matchedTrack.totalWeeks;
      trackLabel = `${getProgramLevelLabel(matchedTrack.level)} • ${matchedTrack.majorName}`;
    }
  }

  // Parallel fetch: TK2 task catalog and track-scoped weekly schedules
  const [tk2Task, schedules] = await Promise.all([
    prisma.deliverableTask.findUnique({
      where: { code: "TK2" },
    }),
    prisma.weeklyTk2Schedule.findMany({
      where: targetTrackId ? { trackId: targetTrackId } : undefined,
      orderBy: { weekNumber: "asc" },
    }),
  ]);

  if (!tk2Task) return notFound();

  // Find all submissions for TK2 across weeks
  const submissions = activeGroup
    ? await prisma.submission.findMany({
        where: {
          groupId: activeGroup.id,
          taskId: tk2Task.id,
          weekNumber: { gt: 0 },
        },
        include: {
          submittedBy: { select: { id: true, name: true } },
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: { reviewer: { select: { id: true, name: true, role: true } } },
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
      totalWeeks={totalWeeks}
      trackLabel={trackLabel}
      schedules={schedules}
      submissionsByWeek={submissionsByWeek}
    />
  );
}
