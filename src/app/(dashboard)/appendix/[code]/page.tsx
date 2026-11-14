import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateTaskAvailability } from "@/lib/workflow";
import { SubmissionBox } from "@/components/SubmissionBox";
import { StickyFeedback } from "@/components/StickyFeedback";
import { ArrowLeft, Layers, Info } from "lucide-react";
import Link from "next/link";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function AppendixPage({ params }: PageProps) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) return null;

  const task = await prisma.deliverableTask.findUnique({
    where: { code },
    include: {
      category: true,
      prerequisiteTask: true,
    },
  });

  if (!task) return notFound();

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

  const allSubmissions = activeGroup
    ? await prisma.submission.findMany({
        where: { groupId: activeGroup.id },
      })
    : [];

  const taskStatus = evaluateTaskAvailability({
    task,
    group: activeGroup,
    allSubmissions,
  });

  const currentSubmission = activeGroup
    ? await prisma.submission.findUnique({
        where: {
          groupId_taskId_weekNumber: {
            groupId: activeGroup.id,
            taskId: task.id,
            weekNumber: 0,
          },
        },
        include: {
          submittedBy: true,
          feedbacks: {
            orderBy: { createdAt: "desc" },
            include: { reviewer: true },
          },
        },
      })
    : null;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <div>
          <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
            {task.category?.title}
          </span>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            {task.title}
          </h2>
          {task.description && (
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">{task.description}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <SubmissionBox
            taskId={task.id}
            groupId={activeGroup?.id}
            taskTitle={task.title}
            isUnlocked={taskStatus.isUnlocked}
            lockReason={taskStatus.reason}
            currentSubmission={currentSubmission}
            userRole={user.role}
          />
        </div>

        <div className="lg:col-span-5">
          <StickyFeedback feedbacks={currentSubmission?.feedbacks || []} />
        </div>
      </div>
    </div>
  );
}
