import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCachedTaskCategories } from "@/lib/masterData";
import { prisma } from "@/lib/prisma";
import { evaluateTaskAvailability } from "@/lib/workflow";
import { SubmissionBox } from "@/components/SubmissionBox";
import { StickyFeedback } from "@/components/StickyFeedback";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function AppendixPage({ params }: PageProps) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) return null;

  // Find active group (for STUDENT/ADVISOR already available from getCurrentUser)
  let activeGroup: any = null;
  if (user.role === "STUDENT") {
    activeGroup = user.groupMemberships[0]?.group || null;
  } else if (user.role === "ADVISOR") {
    activeGroup = user.advisedGroups[0] || null;
  }

  const [taskCategories, previewGroup, initialAllSubmissions, initialCurrentSubmission] =
    await Promise.all([
      getCachedTaskCategories(),
      user.role !== "STUDENT" && user.role !== "ADVISOR"
        ? prisma.projectGroup.findFirst({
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
        ? prisma.submission.findFirst({
            where: {
              groupId: activeGroup.id,
              task: { code },
              weekNumber: 0,
            },
            include: {
              submittedBy: { select: { id: true, name: true } },
              feedbacks: {
                orderBy: { createdAt: "desc" },
                include: { reviewer: { select: { id: true, name: true, role: true } } },
              },
            },
          })
        : Promise.resolve(null),
    ]);

  if (!activeGroup) {
    activeGroup = previewGroup;
  }

  let task: any = null;
  for (const cat of taskCategories) {
    const found = cat.tasks.find((t: any) => t.code === code);
    if (found) {
      task = { ...found, category: { id: cat.id, code: cat.code, title: cat.title } };
      break;
    }
  }
  if (!task) {
    task = await prisma.deliverableTask.findUnique({
      where: { code },
      include: {
        category: true,
        prerequisiteTask: true,
      },
    });
  }

  if (!task || task.category?.code !== "APPENDIX") return notFound();

  const appendixTasks =
    taskCategories.find((c) => c.code === "APPENDIX")?.tasks ?? [task];

  let allSubmissions = initialAllSubmissions ?? [];
  let currentSubmission = initialCurrentSubmission;

  if (activeGroup && initialAllSubmissions === null) {
    [allSubmissions, currentSubmission] = await Promise.all([
      prisma.submission.findMany({
        where: { groupId: activeGroup.id },
        select: {
          taskId: true,
          status: true,
          groupId: true,
          weekNumber: true,
        },
      }),
      prisma.submission.findUnique({
        where: {
          groupId_taskId_weekNumber: {
            groupId: activeGroup.id,
            taskId: task.id,
            weekNumber: 0,
          },
        },
        include: {
          submittedBy: { select: { id: true, name: true } },
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: { reviewer: { select: { id: true, name: true, role: true } } },
          },
        },
      }),
    ]);
  }

  const taskStatus = evaluateTaskAvailability({
    task,
    group: activeGroup,
    allSubmissions,
  });

  const needsRevision =
    currentSubmission?.status === "CHANGES_REQUESTED_TIER1" ||
    currentSubmission?.status === "CHANGES_REQUESTED_TIER2";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <div>
          <span className="text-xs font-bold text-primary uppercase tracking-wider">
            {task.category?.title}
          </span>
          <h2 className="text-2xl font-bold text-ink tracking-tight mt-0.5">
            {task.title}
          </h2>
          {task.description && (
            <p className="text-xs text-ink-muted mt-1 max-w-2xl">{task.description}</p>
          )}
        </div>
      </div>

      {/* Quick Switcher across Appendix items */}
      {appendixTasks.length > 1 && (
        <div className="bg-surface border border-hairline rounded-2xl p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap gap-1.5">
          {appendixTasks.map((t: any) => {
            const isSel = t.code === task.code;
            const sub = allSubmissions.find(
              (s) => s.taskId === t.id && s.weekNumber === 0
            );
            const dotClass =
              sub?.status === "APPROVED"
                ? "bg-emerald-500"
                : sub?.status?.includes("CHANGES_REQUESTED")
                ? "bg-rose-500"
                : sub?.status?.includes("SUBMITTED")
                ? "bg-sky-500"
                : "bg-slate-300";

            return (
              <Link
                key={t.id}
                href={`/appendix/${t.code}`}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  isSel
                    ? "bg-primary text-white border-primary shadow-2xs"
                    : "bg-canvas/50 text-ink-secondary border-hairline hover:bg-surface-tonal"
                }`}
              >
                {!isSel && (
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                )}
                <span>{t.title.split("(")[0].trim()}</span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-7 ${
            needsRevision ? "order-2 lg:order-1" : "order-1"
          }`}
        >
          <SubmissionBox
            taskId={task.id}
            groupId={activeGroup?.id}
            taskTitle="ส่งไฟล์เอกสาร"
            isUnlocked={taskStatus.isUnlocked}
            lockReason={taskStatus.reason}
            currentSubmission={currentSubmission}
            userRole={user.role}
          />
        </div>

        <div
          className={`lg:col-span-5 lg:sticky lg:top-6 ${
            needsRevision ? "order-1 lg:order-2" : "order-2"
          }`}
        >
          <StickyFeedback
            feedbacks={currentSubmission?.feedbacks || []}
            submissionStatus={currentSubmission?.status}
          />
        </div>
      </div>
    </div>
  );
}
