import { getCachedTaskCategories } from "@/lib/masterData";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { evaluateTaskAvailability, TaskStatusInfo } from "@/lib/workflow";

export interface ChapterWorkspaceItem {
  task: {
    id: string;
    code: string;
    sequence: number;
    title: string;
    description: string | null;
  };
  taskStatus: TaskStatusInfo;
  submission: any | null;
}

export async function loadChaptersWorkspaceData(user: any): Promise<{
  activeGroup: any;
  chapters: ChapterWorkspaceItem[];
}> {
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  }

  const canPreviewAnyGroup = isSuperAdmin(user) || isDepartmentHeadUser(user);
  const instructedTrackIds =
    user.instructedTracks?.map((t: { id: string }) => t.id) ?? [];
  const shouldLoadPreview =
    user.role !== "STUDENT" &&
    user.role !== "ADVISOR" &&
    (canPreviewAnyGroup || instructedTrackIds.length > 0);

  const [taskCategories, previewGroup, initialAllSubmissions, initialDetailedSubs] =
    await Promise.all([
      getCachedTaskCategories(),
      shouldLoadPreview
        ? prisma.projectGroup.findFirst({
            where:
              !canPreviewAnyGroup && instructedTrackIds.length > 0
                ? { trackId: { in: instructedTrackIds } }
                : undefined,
            select: {
              id: true,
              topicDefense: { select: { status: true } },
            },
          })
        : Promise.resolve(null),
      activeGroup
        ? prisma.submission.findMany({
            where: { groupId: activeGroup.id },
            select: {
              taskId: true,
              status: true,
              groupId: true,
              weekNumber: true,
            },
          })
        : Promise.resolve(null),
      activeGroup
        ? prisma.submission.findMany({
            where: {
              groupId: activeGroup.id,
              task: { category: { code: "CHAPTERS" } },
              weekNumber: 0,
            },
            include: {
              submittedBy: { select: { id: true, name: true } },
              feedbacks: {
                orderBy: { createdAt: "desc" },
                include: {
                  reviewer: { select: { id: true, name: true, role: true } },
                },
              },
            },
          })
        : Promise.resolve(null),
    ]);

  if (!activeGroup) {
    activeGroup = previewGroup;
  }

  let allSubmissions = initialAllSubmissions ?? [];
  let detailedSubs = initialDetailedSubs ?? [];

  if (activeGroup && initialAllSubmissions === null) {
    [allSubmissions, detailedSubs] = await Promise.all([
      prisma.submission.findMany({
        where: { groupId: activeGroup.id },
        select: {
          taskId: true,
          status: true,
          groupId: true,
          weekNumber: true,
        },
      }),
      prisma.submission.findMany({
        where: {
          groupId: activeGroup.id,
          task: { category: { code: "CHAPTERS" } },
          weekNumber: 0,
        },
        include: {
          submittedBy: { select: { id: true, name: true } },
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: {
              reviewer: { select: { id: true, name: true, role: true } },
            },
          },
        },
      }),
    ]);
  }

  const chaptersCat = taskCategories.find((c) => c.code === "CHAPTERS");
  const chapterTasks = chaptersCat?.tasks ?? [];
  const subByTaskId = new Map(detailedSubs.map((s) => [s.taskId, s]));

  const chapters: ChapterWorkspaceItem[] = chapterTasks.map((t: any) => ({
    task: {
      id: t.id,
      code: t.code,
      sequence: t.sequence,
      title: t.title,
      description: t.description || null,
    },
    taskStatus: evaluateTaskAvailability({
      task: t,
      group: activeGroup,
      allSubmissions,
    }),
    submission: subByTaskId.get(t.id) || null,
  }));

  return { activeGroup, chapters };
}
