import { getCurrentUser } from "@/lib/auth";
import { getActiveTermWithTracks } from "@/lib/academic";
import { getCachedTaskCategories } from "@/lib/masterData";
import { getProgramLevelLabel, getMajorLabel } from "@/lib/permissions";
import { getTopicDefensePassedAt } from "@/lib/tk2Deadline";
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
      select: {
        id: true,
        trackId: true,
        topicDefense: {
          select: {
            status: true,
            examinedAt: true,
            conditionApprovedAt: true,
            updatedAt: true,
          },
        },
        track: { select: { totalWeeks: true, level: true, majorName: true } },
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

  // Single parallel roundtrip: cached task catalog, track-scoped schedules, and TK2 submissions
  const [taskCategories, schedules, submissions] = await Promise.all([
    getCachedTaskCategories(),
    targetTrackId
      ? prisma.weeklyTk2Schedule.findMany({
          where: { trackId: targetTrackId },
          select: {
            id: true,
            weekNumber: true,
            title: true,
            startDate: true,
            endDate: true,
          },
          orderBy: { weekNumber: "asc" },
        })
      : Promise.resolve([]),
    activeGroup
      ? prisma.submission.findMany({
          where: {
            groupId: activeGroup.id,
            task: { code: "TK2" },
            weekNumber: { gt: 0 },
          },
          select: {
            id: true,
            status: true,
            weekNumber: true,
            filePath: true,
            fileName: true,
            fileSize: true,
            signedBackupUrl: true,
            firstSubmittedAt: true,
            submittedAt: true,
            isLate: true,
            submittedBy: { select: { id: true, name: true } },
            feedbacks: {
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                reviewerId: true,
                reviewerTier: true,
                action: true,
                comment: true,
                createdAt: true,
                reviewer: { select: { id: true, name: true, role: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  let tk2Task: { id: string } | null = null;
  for (const cat of taskCategories) {
    const found = cat.tasks.find((t: any) => t.code === "TK2");
    if (found) {
      tk2Task = { id: found.id };
      break;
    }
  }
  if (!tk2Task) {
    tk2Task = await prisma.deliverableTask.findUnique({
      where: { code: "TK2" },
      select: { id: true },
    });
  }

  if (!tk2Task) return notFound();

  const submissionsByWeek: Record<number, any> = {};
  for (const s of submissions) {
    if (s.weekNumber) {
      submissionsByWeek[s.weekNumber] = s;
    }
  }

  const isDefensePassed = activeGroup?.topicDefense?.status === "PASSED";
  const defensePassedAt = getTopicDefensePassedAt(activeGroup?.topicDefense);

  return (
    <Tk2ClientView
      taskId={tk2Task.id}
      groupId={activeGroup?.id || ""}
      userRole={user.role}
      isDefensePassed={isDefensePassed}
      defensePassedAtIso={defensePassedAt ? defensePassedAt.toISOString() : null}
      totalWeeks={totalWeeks}
      trackLabel={trackLabel}
      schedules={schedules}
      submissionsByWeek={submissionsByWeek}
      serverNowMs={Date.now()}
    />
  );
}
