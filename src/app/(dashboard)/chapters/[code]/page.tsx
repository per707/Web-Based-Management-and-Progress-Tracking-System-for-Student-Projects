import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCachedTaskCategories } from "@/lib/masterData";
import { prisma } from "@/lib/prisma";
import { evaluateTaskAvailability } from "@/lib/workflow";
import { SubmissionBox } from "@/components/SubmissionBox";
import { StickyFeedback } from "@/components/StickyFeedback";
import { ArrowLeft, Info } from "lucide-react";
import Link from "next/link";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function ChapterPage({ params }: PageProps) {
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

  if (!task) return notFound();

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
            include: {
              reviewer: { select: { id: true, name: true, role: true } },
            },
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
      {/* Top Breadcrumb & Task Header */}
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          กลับสู่หน้าหลัก
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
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
      </div>

      {/* Dynamic Submission & Review Progress Visualizer */}
      {(() => {
        const subStatus = currentSubmission?.status || "DRAFT";
        const isStep1Active =
          subStatus === "DRAFT" ||
          !currentSubmission ||
          subStatus === "CHANGES_REQUESTED_TIER1" ||
          subStatus === "CHANGES_REQUESTED_TIER2";
        const isStep2Active = subStatus === "SUBMITTED_TIER1";
        const isStep3Active = subStatus === "SUBMITTED_TIER2";
        const isStep4Active = subStatus === "APPROVED";

        const currentStepNum = isStep4Active
          ? 4
          : isStep3Active
          ? 3
          : isStep2Active
          ? 2
          : 1;
        const currentStepLabel = isStep4Active
          ? "อนุมัติสมบูรณ์"
          : isStep3Active
          ? "ประจำวิชาพิจารณา (ขั้นสุดท้าย)"
          : isStep2Active
          ? "ที่ปรึกษาพิจารณา (ขั้นต้น)"
          : "นักศึกษาส่งงาน";

        return (
          <div className="bg-surface border border-hairline rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            {/* Mobile (< md): Compact 1-line Progress Bar */}
            <div className="md:hidden space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink truncate">
                  ขั้นตอนที่ {currentStepNum}/4 •{" "}
                  <span className="text-primary">{currentStepLabel}</span>
                </span>
                <span className="text-[11px] font-semibold text-ink-muted tabular-nums shrink-0">
                  {currentStepNum * 25}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${currentStepNum * 25}%` }}
                />
              </div>
            </div>

            {/* Desktop (>= md): 4-Step Tonal Grid */}
            <div className="hidden md:block">
              <div className="flex items-center gap-2 text-xs font-bold text-ink mb-3.5 pb-2.5 border-b border-hairline">
                <Info className="w-4 h-4 text-primary shrink-0" />
                <span>ขั้นตอนการส่งและตรวจพิจารณา</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full text-xs">
                {/* Step 1: Student Submission */}
                <div
                  className={`min-w-0 p-3.5 rounded-xl transition-all ${
                    isStep1Active
                      ? "bg-emerald-50/75 border border-primary/40 ring-2 ring-emerald-500/20"
                      : "bg-emerald-50/50 border border-emerald-200/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <span
                      className={`font-bold ${
                        isStep1Active ? "text-emerald-950" : "text-emerald-800"
                      }`}
                    >
                      1. นักศึกษาส่งงาน
                    </span>
                    {isStep1Active ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        ขั้นตอนปัจจุบัน
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        ✓ ส่งแล้ว
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    อัปโหลดไฟล์ PDF หรือ Word เข้ากล่องส่ง
                  </p>
                </div>

                {/* Step 2: Advisor Queue */}
                <div
                  className={`p-3.5 rounded-xl transition-all ${
                    isStep2Active
                      ? "bg-purple-50 border border-purple-300 ring-2 ring-purple-200/70"
                      : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED"
                      ? "bg-emerald-50/50 border border-emerald-200/70"
                      : "bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <span
                      className={`font-bold ${
                        isStep2Active
                          ? "text-purple-900"
                          : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED"
                          ? "text-emerald-800"
                          : "text-ink-secondary"
                      }`}
                    >
                      2. ที่ปรึกษาพิจารณา (ขั้นต้น)
                    </span>
                    {isStep2Active ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 shrink-0 animate-pulse">
                        กำลังพิจารณา
                      </span>
                    ) : subStatus === "SUBMITTED_TIER2" || subStatus === "APPROVED" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        ✓ ผ่านแล้ว
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    อาจารย์ที่ปรึกษากลั่นกรองและให้ข้อเสนอแนะ
                  </p>
                </div>

                {/* Step 3: Instructor Queue */}
                <div
                  className={`p-3.5 rounded-xl transition-all ${
                    isStep3Active
                      ? "bg-blue-50 border border-blue-300 ring-2 ring-blue-200/70"
                      : subStatus === "APPROVED"
                      ? "bg-emerald-50/50 border border-emerald-200/70"
                      : "bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <span
                      className={`font-bold ${
                        isStep3Active
                          ? "text-blue-900"
                          : subStatus === "APPROVED"
                          ? "text-emerald-800"
                          : "text-ink-secondary"
                      }`}
                    >
                      3. ประจำวิชาพิจารณา (ขั้นสุดท้าย)
                    </span>
                    {isStep3Active ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 shrink-0 animate-pulse">
                        กำลังพิจารณา
                      </span>
                    ) : subStatus === "APPROVED" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        ✓ ผ่านแล้ว
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    อาจารย์ประจำวิชาพิจารณาอนุมัติผลสมบูรณ์
                  </p>
                </div>

                {/* Step 4: Approved */}
                <div
                  className={`p-3.5 rounded-xl transition-all ${
                    isStep4Active
                      ? "bg-emerald-50 border border-emerald-400 ring-2 ring-emerald-200/70"
                      : "bg-slate-50/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <span
                      className={`font-bold ${
                        isStep4Active ? "text-emerald-950" : "text-ink-secondary"
                      }`}
                    >
                      4. อนุมัติสมบูรณ์
                    </span>
                    {isStep4Active && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        ✓ สำเร็จ
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted leading-relaxed">
                    บันทึกผลและปลดล็อกบทถัดไป
                  </p>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Grid: Priority-ordered on Mobile when Revision is Needed */}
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
