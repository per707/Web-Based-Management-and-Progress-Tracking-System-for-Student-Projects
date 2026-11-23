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

  // Parallel lean fetch: group status submissions and current chapter submission
  const [allSubmissions, currentSubmission] = activeGroup
    ? await Promise.all([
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
              include: {
                reviewer: { select: { id: true, name: true, role: true } },
              },
            },
          },
        }),
      ])
    : [[], null];

  const taskStatus = evaluateTaskAvailability({
    task,
    group: activeGroup,
    allSubmissions,
  });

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

      {/* Dynamic Two-Tier Review Flow Visualizer */}
      {(() => {
        const subStatus = currentSubmission?.status || "DRAFT";
        const isStep1Active = subStatus === "DRAFT" || !currentSubmission || subStatus === "REVISION_REQUIRED";
        const isStep2Active = subStatus === "SUBMITTED_TIER1";
        const isStep3Active = subStatus === "SUBMITTED_TIER2";
        const isStep4Active = subStatus === "APPROVED";

        return (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Info className="w-4 h-4 text-indigo-600" />
                <span>กระบวนการพิจารณา 2 ลำดับขั้น (Two-Tier Evaluation Workflow)</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                * ต้องผ่านการพิจารณาครบทั้ง 2 ระดับจึงจะถือว่าผ่านบทสมบูรณ์
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {/* Step 1: Student Submission */}
              <div
                className={`p-3.5 rounded-xl border transition-all ${
                  isStep1Active
                    ? "bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-200/70"
                    : "bg-slate-50/60 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`font-bold ${isStep1Active ? "text-indigo-900" : "text-slate-700"}`}>
                    1. นักศึกษาส่งงาน
                  </span>
                  {isStep1Active && (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-indigo-200 text-indigo-900">
                      ขั้นตอนปัจจุบัน
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  อัปโหลดไฟล์ PDF/Word เข้ากล่องส่ง
                </p>
              </div>

              {/* Step 2: Advisor Queue */}
              <div
                className={`p-3.5 rounded-xl border transition-all ${
                  isStep2Active
                    ? "bg-purple-50 border-purple-400 ring-2 ring-purple-200 shadow-2xs"
                    : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED"
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-slate-50/60 border-slate-200 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`font-bold ${
                      isStep2Active
                        ? "text-purple-900"
                        : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED"
                        ? "text-emerald-800"
                        : "text-slate-700"
                    }`}
                  >
                    2. ที่ปรึกษาพิจารณา (ขั้นต้น)
                  </span>
                  {isStep2Active ? (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-purple-200 text-purple-900 animate-pulse">
                      กำลังพิจารณา
                    </span>
                  ) : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED" ? (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                      ✓ ผ่านแล้ว
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  อาจารย์ที่ปรึกษากลั่นกรองและให้ข้อเสนอแนะ
                </p>
              </div>

              {/* Step 3: Instructor Queue */}
              <div
                className={`p-3.5 rounded-xl border transition-all ${
                  isStep3Active
                    ? "bg-blue-50 border-blue-400 ring-2 ring-blue-200 shadow-2xs"
                    : subStatus === "APPROVED"
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-slate-50/60 border-slate-200 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`font-bold ${
                      isStep3Active
                        ? "text-blue-900"
                        : subStatus === "APPROVED"
                        ? "text-emerald-800"
                        : "text-slate-700"
                    }`}
                  >
                    3. ประจำวิชาพิจารณา (ขั้นสุดท้าย)
                  </span>
                  {isStep3Active ? (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-blue-200 text-blue-900 animate-pulse">
                      กำลังพิจารณา
                    </span>
                  ) : subStatus === "APPROVED" ? (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                      ✓ ผ่านแล้ว
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  อาจารย์ประจำวิชาพิจารณาอนุมัติผลสมบูรณ์
                </p>
              </div>

              {/* Step 4: Approved */}
              <div
                className={`p-3.5 rounded-xl border transition-all ${
                  isStep4Active
                    ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200 shadow-2xs"
                    : "bg-slate-50/60 border-slate-200 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`font-bold ${isStep4Active ? "text-emerald-900" : "text-slate-700"}`}>
                    4. อนุมัติสมบูรณ์
                  </span>
                  {isStep4Active && (
                    <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900">
                      ✓ สำเร็จ
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  บันทึกผลและปลดล็อกบทถัดไป
                </p>
              </div>
            </div>
          </div>
        );
      })()}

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
