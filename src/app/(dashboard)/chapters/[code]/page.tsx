import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { evaluateTaskAvailability } from "@/lib/workflow";
import { SubmissionBox } from "@/components/SubmissionBox";
import { StickyFeedback } from "@/components/StickyFeedback";
import { ArrowLeft, BookOpen, CheckCircle, Clock, Info } from "lucide-react";
import Link from "next/link";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function ChapterPage({ params }: PageProps) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) return null;

  // Find task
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

  // Current submission for this task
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
      {/* Top Breadcrumb & Task Header */}
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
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
      </div>

      {/* Two-Tier Review Flow Visualizer */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 mb-3">
          <Info className="w-4 h-4 text-indigo-600" />
          <span>เส้นทางการตรวจ 2 ระดับ (Two-Tier Review Workflow)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-center text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-700">1. นักศึกษาส่งงาน</span>
            <p className="text-[11px] text-slate-500 mt-0.5">ใส่ไฟล์ลงกล่องเดี่ยว</p>
          </div>
          <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
            <span className="font-bold text-purple-800">2. คิวอาจารย์ที่ปรึกษา (ด่าน 1)</span>
            <p className="text-[11px] text-purple-600 mt-0.5">ตรวจกลั่นกรอง / สั่งแก้</p>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <span className="font-bold text-blue-800">3. คิวอาจารย์ประจำวิชา (ด่าน 2)</span>
            <p className="text-[11px] text-blue-600 mt-0.5">ตรวจด่านสุดท้าย</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="font-bold text-emerald-800">4. ผ่านสมบูรณ์</span>
            <p className="text-[11px] text-emerald-600 mt-0.5">ปลดล็อกบทถัดไป</p>
          </div>
        </div>
      </div>

      {/* Main Grid: Submission Box & Sticky Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Single Submission Box Overwrite (7 cols) */}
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

        {/* Right: Sticky Feedback (5 cols) */}
        <div className="lg:col-span-5">
          <StickyFeedback feedbacks={currentSubmission?.feedbacks || []} />
        </div>
      </div>
    </div>
  );
}
