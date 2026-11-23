"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { undoAdvisorApprovalAction } from "@/actions/submissionActions";
import {
  ArrowLeft,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Eye,
  Download,
  X,
  Users,
  UserCheck,
  CalendarCheck,
  BookOpen,
  FileSpreadsheet,
  Layers,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Undo2,
} from "lucide-react";

interface GroupProjectArchiveViewProps {
  currentUser: any;
  group: any;
  chapterTasks: any[];
  tk2Schedules: any[];
  appendixTasks: any[];
  submissions: any[];
}

export function GroupProjectArchiveView({
  currentUser,
  group,
  chapterTasks,
  tk2Schedules,
  appendixTasks,
  submissions,
}: GroupProjectArchiveViewProps) {
  const [activeTab, setActiveTab] = useState<"CHAPTERS" | "TK2" | "APPENDIX">("CHAPTERS");
  const [previewFile, setPreviewFile] = useState<{
    filePath: string;
    fileName: string;
    fileSize?: number;
    title: string;
  } | null>(null);

  const [expandedFeedbacks, setExpandedFeedbacks] = useState<Record<string, boolean>>({});
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const canUndoAdvisorApproval = (sub?: any) => {
    if (!sub || sub.status !== "SUBMITTED_TIER2") return false;
    const isAdvisor = group.advisorId === currentUser?.id;
    return isAdvisor || currentUser?.role === "ADMIN";
  };

  const handleUndoApproval = (subId: string) => {
    if (
      !confirm(
        "ยืนยันการยกเลิกการเห็นชอบผลงานชิ้นนี้หรือไม่?\n\nเมื่อยกเลิกแล้ว เอกสารจะถูกดึงกลับมาอยู่ที่รายการรอพิจารณาของอาจารย์ที่ปรึกษาตามเดิม เพื่อให้ท่านพิจารณาทบทวนใหม่ได้"
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await undoAdvisorApprovalAction(subId);
      if (res?.error) {
        alert(res.error);
      } else {
        router.refresh();
      }
    });
  };

  const toggleFeedback = (key: string) => {
    setExpandedFeedbacks((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Helper to map submissions by task code and weekNumber
  const getSubmission = (taskId: string, weekNumber: number = 0) => {
    return submissions.find(
      (s) => s.taskId === taskId && s.weekNumber === weekNumber
    );
  };

  // Helper for status badge styling
  const renderStatusBadge = (status?: string) => {
    switch (status) {
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>✓ อนุมัติสมบูรณ์ (ประจำวิชา)</span>
          </span>
        );
      case "SUBMITTED_TIER2":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>รออาจารย์ประจำวิชาอนุมัติ</span>
          </span>
        );
      case "SUBMITTED_TIER1":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>รออาจารย์ที่ปรึกษาพิจารณา</span>
          </span>
        );
      case "CHANGES_REQUESTED_TIER1":
      case "CHANGES_REQUESTED_TIER2":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span>สั่งให้แก้ไข</span>
          </span>
        );
      case "DRAFT":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            <span>ฉบับร่าง (ยังไม่กดยืนยันส่ง)</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-50 text-slate-400 border border-slate-200">
            <span>ยังไม่ได้ส่ง</span>
          </span>
        );
    }
  };

  const isDefensePassed = group.topicDefense?.status === "PASSED";
  const totalWeeks = group.track?.totalWeeks || tk2Schedules.length || 18;
  const levelLabel =
    group.track?.level === "PVS" ? "ปวส." : group.track?.level === "PVC" ? "ปวช." : "";

  // Approved count
  const approvedChapters = submissions.filter(
    (s) => s.status === "APPROVED" && s.task?.code?.startsWith("CH") && s.weekNumber === 0
  ).length;

  const submittedTk2Count = submissions.filter(
    (s) => s.weekNumber > 0 && s.status !== "DRAFT"
  ).length;

  return (
    <div className="space-y-6">
      {/* Back Link */}
      <div>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับหน้ารายการโครงงานทั้งหมด</span>
        </Link>
      </div>

      {/* Group Header Card */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {group.projectCode}
              </span>
              {group.track && (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  {levelLabel} {group.track.majorName} ({totalWeeks} สัปดาห์)
                </span>
              )}
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5 ${
                  isDefensePassed
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {isDefensePassed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>ผ่านสอบหัวข้อแล้ว (สามารถส่งเล่มรายงานได้)</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>รอนำเสนอหัวข้อโครงการ</span>
                  </>
                )}
              </span>
            </div>

            <h1 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight leading-snug">
              {group.titleTh}
            </h1>
            {group.titleEn && (
              <p className="text-xs md:text-sm text-slate-400 italic">
                {group.titleEn}
              </p>
            )}
          </div>

          {/* Quick Stats Banner */}
          <div className="flex sm:flex-row md:flex-col gap-2 shrink-0 self-start md:self-auto">
            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right">
              <div className="text-[10px] text-slate-400 font-semibold">เล่มรายงานที่ผ่าน</div>
              <div className="text-base font-bold text-slate-800">{approvedChapters}/5 บท</div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right">
              <div className="text-[10px] text-slate-400 font-semibold">ส่ง ทค.2 แล้ว</div>
              <div className="text-base font-bold text-slate-800">
                {submittedTk2Count}/{totalWeeks} วีค
              </div>
            </div>
          </div>
        </div>

        {/* Advisor and Members Metadata */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="flex items-center gap-2 p-3 rounded-xl bg-purple-50/60 border border-purple-100">
            <UserCheck className="w-4 h-4 text-purple-600 shrink-0" />
            <div>
              <span className="text-purple-700 font-semibold">ครูที่ปรึกษาโครงการ: </span>
              <strong className="text-purple-950 font-bold">
                {group.advisor?.name || "ยังไม่มีที่ปรึกษา"}
              </strong>
            </div>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-slate-500 font-semibold">สมาชิกในกลุ่ม: </span>
              <span className="text-slate-700">
                {group.members
                  ?.map((m: any) => `${m.user?.name} (${m.user?.studentCode || m.user?.username || "ไม่มีรหัส"})`)
                  .join(", ") || "ไม่มีสมาชิก"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-px overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("CHAPTERS")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "CHAPTERS"
              ? "bg-white text-indigo-700 border-t-2 border-x border-indigo-600 -mb-px shadow-xs"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>เล่มรายงานโครงงาน (บทที่ 1 – 5)</span>
          <span className="px-2 py-0.5 text-[10px] rounded-full bg-indigo-100 text-indigo-800 font-bold">
            {approvedChapters}/5
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("TK2")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "TK2"
              ? "bg-white text-indigo-700 border-t-2 border-x border-indigo-600 -mb-px shadow-xs"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>รายงานประจำสัปดาห์ (แบบ ทค.2)</span>
          <span className="px-2 py-0.5 text-[10px] rounded-full bg-slate-100 text-slate-700 font-bold">
            {submittedTk2Count}/{totalWeeks}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("APPENDIX")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "APPENDIX"
              ? "bg-white text-indigo-700 border-t-2 border-x border-indigo-600 -mb-px shadow-xs"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>เอกสารภาคผนวกและชิ้นงาน</span>
        </button>
      </div>

      {/* Tab Content 1: Chapters 1 to 5 */}
      {activeTab === "CHAPTERS" && (
        <div className="space-y-4">
          {chapterTasks.map((task) => {
            const sub = getSubmission(task.id, 0);
            const feedbackKey = `CH_${task.id}`;
            const feedbacks = sub?.feedbacks || [];
            const hasFeedbacks = feedbacks.length > 0;

            return (
              <div
                key={task.id}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-slate-300 transition-all space-y-3"
              >
                {/* Chapter Title & Status */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-600 uppercase">
                      {task.code}
                    </span>
                    <h3 className="text-base font-bold text-slate-800">{task.title}</h3>
                    {task.description && (
                      <p className="text-xs text-slate-400 mt-0.5">{task.description}</p>
                    )}
                  </div>
                  <div className="self-start sm:self-auto">
                    {renderStatusBadge(sub?.status)}
                  </div>
                </div>

                {/* Submission File & Actions */}
                {sub?.filePath ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 break-all select-all block">
                          {sub.fileName || "เอกสารโครงงาน"}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                          <span>
                            ผู้ส่ง: <strong>{sub.submittedBy?.name || "สมาชิกในกลุ่ม"}</strong>
                          </span>
                          <span>•</span>
                          <span>
                            เมื่อ:{" "}
                            {sub.submittedAt
                              ? new Date(sub.submittedAt).toLocaleString("th-TH")
                              : "-"}
                          </span>
                          {sub.fileSize && (
                            <>
                              <span>•</span>
                              <span>{(sub.fileSize / 1024 / 1024).toFixed(2)} MB</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Preview & Download Buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewFile({
                            filePath: sub.filePath,
                            fileName: sub.fileName || "document",
                            fileSize: sub.fileSize,
                            title: task.title,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer shadow-2xs"
                        title="เปิดดูตัวอย่างเอกสาร"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>ดูตัวอย่าง</span>
                      </button>
                      <a
                        href={sub.filePath}
                        download={sub.fileName || "document"}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors shadow-2xs"
                        title="ดาวน์โหลดไฟล์ลงเครื่อง"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>ดาวน์โหลด</span>
                      </a>
                      {canUndoAdvisorApproval(sub) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleUndoApproval(sub.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                          title="ยกเลิกการเห็นชอบ (ดึงเอกสารกลับมาพิจารณาทบทวนใหม่)"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          <span>ถอนผลอนุมัติ</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50/50 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                    กลุ่มยังไม่ได้ส่งเอกสารในบทนี้
                  </div>
                )}

                {/* Feedback History Expander */}
                {hasFeedbacks && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => toggleFeedback(feedbackKey)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-3 py-1 rounded-lg border border-amber-200 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                      <span>ประวัติคำแนะนำของอาจารย์ผู้ตรวจ ({feedbacks.length} รายการ)</span>
                      {expandedFeedbacks[feedbackKey] ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {expandedFeedbacks[feedbackKey] && (
                      <div className="mt-2.5 space-y-2 p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                        {feedbacks.map((fb: any) => (
                          <div
                            key={fb.id}
                            className="p-2.5 rounded-lg bg-white border border-amber-200/70 text-xs space-y-1 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                <span>{fb.reviewer?.name}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-normal">
                                  {fb.reviewerTier === 1
                                    ? "อาจารย์ที่ปรึกษา"
                                    : "อาจารย์ประจำวิชา"}
                                </span>
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(fb.createdAt).toLocaleString("th-TH")}
                              </span>
                            </div>
                            <p className="text-slate-700 leading-relaxed font-mono text-[11px] bg-slate-50 p-2 rounded border border-slate-100">
                              {fb.comment}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab Content 2: TK2 Weekly Logbook */}
      {activeTab === "TK2" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center justify-between">
            <span>
              รายงานผลการปฏิบัติงานรายสัปดาห์ (แบบ ทค.2) ตลอด {totalWeeks} สัปดาห์ ส่งแล้ว{" "}
              <strong>{submittedTk2Count}</strong> จากทั้งหมด {totalWeeks} สัปดาห์
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tk2Schedules.map((sched) => {
              // Find submission for this week
              const sub = submissions.find((s) => s.weekNumber === sched.weekNumber);
              const isSubmitted = !!sub?.filePath;

              return (
                <div
                  key={sched.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                    isSubmitted
                      ? "bg-white border-slate-200 shadow-2xs"
                      : "bg-slate-50/50 border-slate-200/80 text-slate-400"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-bold text-indigo-700">
                        สัปดาห์ที่ {sched.weekNumber}
                      </span>
                      {renderStatusBadge(sub?.status)}
                    </div>
                    <h4 className="text-xs font-semibold text-slate-800 line-clamp-1">
                      {sched.title}
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(sched.startDate).toLocaleDateString("th-TH")} -{" "}
                      {new Date(sched.endDate).toLocaleDateString("th-TH")}
                    </p>
                  </div>

                  {isSubmitted && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[10px] text-slate-500 truncate max-w-[150px]">
                        {sub.fileName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFile({
                              filePath: sub.filePath,
                              fileName: sub.fileName || `TK2-Week-${sched.weekNumber}`,
                              fileSize: sub.fileSize,
                              title: `แบบ ทค.2 สัปดาห์ที่ ${sched.weekNumber}`,
                            })
                          }
                          className="px-2 py-1 rounded text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer"
                        >
                          ดูตัวอย่าง
                        </button>
                        <a
                          href={sub.filePath}
                          download={sub.fileName}
                          className="px-2 py-1 rounded text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200"
                        >
                          ดาวน์โหลด
                        </a>
                        {canUndoAdvisorApproval(sub) && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUndoApproval(sub.id)}
                            className="px-2 py-1 rounded text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 cursor-pointer disabled:opacity-50"
                            title="ยกเลิกการเห็นชอบ (ดึงกลับมาพิจารณาใหม่)"
                          >
                            ถอนอนุมัติ
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Content 3: Appendix Tasks */}
      {activeTab === "APPENDIX" && (
        <div className="space-y-4">
          {appendixTasks.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white border border-slate-200 text-xs text-slate-400">
              ไม่มีรายการเอกสารภาคผนวกในระบบ
            </div>
          ) : (
            appendixTasks.map((task) => {
              const sub = getSubmission(task.id, 0);

              return (
                <div
                  key={task.id}
                  className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <span className="text-[11px] font-bold text-indigo-600 uppercase">
                        {task.code}
                      </span>
                      <h4 className="text-sm font-bold text-slate-800">{task.title}</h4>
                      {task.description && (
                        <p className="text-xs text-slate-400">{task.description}</p>
                      )}
                    </div>
                    <div>{renderStatusBadge(sub?.status)}</div>
                  </div>

                  {sub?.filePath ? (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 break-all select-all block">
                          {sub.fileName}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          ส่งเมื่อ {new Date(sub.submittedAt).toLocaleString("th-TH")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFile({
                              filePath: sub.filePath,
                              fileName: sub.fileName,
                              fileSize: sub.fileSize,
                              title: task.title,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer"
                        >
                          ดูตัวอย่าง
                        </button>
                        <a
                          href={sub.filePath}
                          download={sub.fileName}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200"
                        >
                          ดาวน์โหลด
                        </a>
                        {canUndoAdvisorApproval(sub) && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUndoApproval(sub.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                            title="ยกเลิกการเห็นชอบ (ดึงกลับมาพิจารณาใหม่)"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>ถอนผลอนุมัติ</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50/50 border border-dashed border-slate-200 text-center text-xs text-slate-400">
                      กลุ่มยังไม่ได้ส่งเอกสารส่วนนี้
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Global Preview Modal */}
      {previewFile && (
        <div
          onClick={() => setPreviewFile(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-800 truncate max-w-md">
                    {previewFile.fileName}
                  </h4>
                  <p className="text-[11px] text-slate-500 truncate">
                    {previewFile.title}{" "}
                    {previewFile.fileSize
                      ? `• ${(previewFile.fileSize / 1024 / 1024).toFixed(2)} MB`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.filePath}
                  download={previewFile.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                  title="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 p-4 bg-slate-100 overflow-auto flex items-center justify-center min-h-[420px]">
              {previewFile.filePath.toLowerCase().endsWith(".pdf") ||
              previewFile.fileName?.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  src={previewFile.filePath}
                  className="w-full h-[70vh] rounded-xl bg-white border border-slate-200 shadow-inner"
                  title="PDF Preview"
                />
              ) : (
                <div className="max-w-md w-full bg-white p-6 rounded-2xl border border-slate-200 shadow-sm text-center">
                  <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-100">
                    <FileText className="w-8 h-8" />
                  </div>
                  <h5 className="text-base font-bold text-slate-800 mb-1 break-all">
                    {previewFile.fileName}
                  </h5>
                  <p className="text-xs text-slate-500 mb-4">
                    ไฟล์ประเภท Microsoft Word (.docx)
                    {previewFile.fileSize
                      ? ` • ขนาด ${(previewFile.fileSize / 1024 / 1024).toFixed(2)} MB`
                      : ""}
                  </p>
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800 space-y-1.5 mb-5">
                    <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      คำแนะนำสำหรับการดูเอกสาร Word:
                    </p>
                    <p className="text-[11px] leading-relaxed text-amber-800">
                      เว็บเบราว์เซอร์ไม่สามารถแสดงผลไฟล์ .docx แบบอินไลน์ได้ กรุณาดาวน์โหลดไฟล์เพื่อเปิดอ่านในโปรแกรม Microsoft Word หรือแนะนำให้นักศึกษาแปลงไฟล์เป็น PDF (.pdf) ก่อนส่งในครั้งถัดไป
                    </p>
                  </div>
                  <a
                    href={previewFile.filePath}
                    download={previewFile.fileName}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>ดาวน์โหลดไฟล์เพื่อเปิดใน Word</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

