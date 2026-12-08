"use client";

import { useState } from "react";
import Link from "next/link";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";
import { ExpandableText } from "@/components/ExpandableText";
import {
  ArrowLeft,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  Download,
  ExternalLink,
  X,
  Users,
  UserCheck,
  BookOpen,
  FileSpreadsheet,
  Layers,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Image as ImageIcon,
  Link2,
} from "lucide-react";

interface GroupProjectArchiveViewProps {
  currentUser?: any;
  group: any;
  chapterTasks: any[];
  tk2Schedules: any[];
  appendixTasks: any[];
  submissions: any[];
  assignments?: any[];
}

export function GroupProjectArchiveView({
  currentUser,
  group,
  chapterTasks,
  tk2Schedules,
  appendixTasks,
  submissions,
  assignments = [],
}: GroupProjectArchiveViewProps) {
  const [activeTab, setActiveTab] = useState<
    "CHAPTERS" | "TK2" | "ASSIGNMENTS" | "APPENDIX"
  >("CHAPTERS");
  const isStudent = currentUser?.role === "STUDENT";
  const [previewFile, setPreviewFile] = useState<{
    filePath: string;
    fileName: string;
    fileSize?: number;
    title: string;
  } | null>(null);

  const [expandedFeedbacks, setExpandedFeedbacks] = useState<Record<string, boolean>>({});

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
  const approvedAssignmentsCount = assignments.filter(
    (a) => a.submissions?.[0]?.status === "APPROVED"
  ).length;

  return (
    <div className="space-y-6">
      {/* Back Link */}
      <div>
        <Link
          href={isStudent ? "/dashboard" : "/projects"}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {isStudent ? "กลับหน้าภาพรวมโครงงาน" : "กลับหน้ารายการโครงงานทั้งหมด"}
          </span>
        </Link>
      </div>

      {/* Group Header Card */}
      <div className="p-6 rounded-3xl bg-surface border border-hairline shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-canvas text-ink border border-hairline">
                {group.projectCode || "รอรหัสโครงงาน"}
              </span>
              {group.track && (
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-fg">
                  {levelLabel} {group.track.majorName} ({totalWeeks} สัปดาห์)
                </span>
              )}
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1.5 ${isDefensePassed
                    ? "bg-status-success-bg text-status-success-fg"
                    : "bg-status-warning-bg text-status-warning-fg"
                  }`}
              >
                {isDefensePassed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>ผ่านสอบหัวข้อแล้ว</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>รอนำเสนอหัวข้อโครงการ</span>
                  </>
                )}
              </span>
            </div>

            <h1 className="text-xl md:text-2xl font-bold text-ink tracking-tight leading-snug">
              {group.titleTh}
            </h1>
            {group.titleEn && (
              <p className="text-xs md:text-sm text-ink-muted italic">
                {group.titleEn}
              </p>
            )}
          </div>

          {/* Quick Stats Banner */}
          <div className="flex sm:flex-row md:flex-col gap-2 shrink-0 self-start md:self-auto">
            <div className="px-4 py-2 rounded-2xl bg-canvas border border-hairline text-right">
              <div className="text-[10px] text-ink-muted font-semibold">เล่มรายงานที่ผ่าน</div>
              <div className="text-base font-bold text-ink">{approvedChapters}/5 บท</div>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-canvas border border-hairline text-right">
              <div className="text-[10px] text-ink-muted font-semibold">ส่ง ทค.2 แล้ว</div>
              <div className="text-base font-bold text-ink">
                {submittedTk2Count}/{totalWeeks} สัปดาห์
              </div>
            </div>
          </div>
        </div>

        {/* Advisor and Members Metadata */}
        <div className="pt-4 border-t border-hairline grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-50/55 border border-emerald-200/70">
            <UserCheck className="w-4 h-4 text-primary shrink-0" />
            <div>
              <span className="text-emerald-800 font-semibold">ครูที่ปรึกษาโครงการ: </span>
              <strong className="text-ink font-bold">
                {group.advisor?.name || "ยังไม่มีที่ปรึกษา"}
              </strong>
            </div>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-2xl bg-canvas/70 border border-hairline">
            <Users className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
            <div>
              <span className="text-ink-muted font-semibold">สมาชิกในกลุ่ม: </span>
              <span className="text-ink-secondary">
                {group.members
                  ?.map((m: any) => `${m.user?.name} (${m.user?.studentCode || m.user?.username || "ไม่มีรหัส"})`)
                  .join(", ") || "ไม่มีสมาชิก"}
              </span>
            </div>
          </div>
        </div>

        {/* TK1 Signed File Strip */}
        {group.topicDefense?.tk1FileUrl && (
          <div className="p-3.5 rounded-2xl bg-canvas/60 border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-primary border border-emerald-200 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-ink">
                  แบบเสนอหัวข้อโครงงาน (ทค.1)
                </div>
                <div className="text-[11px] text-ink-muted">
                  {group.topicDefense.tk1Status === "APPROVED"
                    ? "ลงนามอนุมัติครบ 3 ลำดับขั้นแล้ว"
                    : "ฉบับที่ส่งเข้าระบบล่าสุด"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setPreviewFile({
                    filePath: group.topicDefense.tk1FileUrl,
                    fileName: `TK1_${group.projectCode || "document"}.pdf`,
                    title: "แบบเสนอหัวข้อโครงงาน (ทค.1)",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>ดูตัวอย่าง ทค.1</span>
              </button>
              <a
                href={group.topicDefense.tk1FileUrl}
                download={`TK1_${group.projectCode || "document"}.pdf`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลด</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-hairline pb-px overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("CHAPTERS")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${activeTab === "CHAPTERS"
              ? "bg-surface text-primary border-t-2 border-x border-primary -mb-px shadow-xs"
              : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
            }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>เล่มรายงานโครงงาน (บทที่ 1–5)</span>
          <span className="px-2 py-0.5 text-[10px] rounded-full bg-emerald-100 text-emerald-800 font-bold">
            {approvedChapters}/5
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("TK2")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${activeTab === "TK2"
              ? "bg-surface text-primary border-t-2 border-x border-primary -mb-px shadow-xs"
              : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
            }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>รายงานประจำสัปดาห์ (ทค.2)</span>
          <span className="px-2 py-0.5 text-[10px] rounded-full bg-canvas text-ink-secondary font-bold">
            {submittedTk2Count}/{totalWeeks}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ASSIGNMENTS")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${activeTab === "ASSIGNMENTS"
              ? "bg-surface text-primary border-t-2 border-x border-primary -mb-px shadow-xs"
              : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
            }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>สอบย่อย</span>
          {assignments.length > 0 && (
            <span className="px-2 py-0.5 text-[10px] rounded-full bg-canvas text-ink-secondary font-bold">
              {approvedAssignmentsCount}/{assignments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("APPENDIX")}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${activeTab === "APPENDIX"
              ? "bg-surface text-primary border-t-2 border-x border-primary -mb-px shadow-xs"
              : "text-ink-muted hover:text-ink hover:bg-surface-tonal"
            }`}
        >
          <Layers className="w-4 h-4" />
          <span>ส่วนประกอบเล่ม</span>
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
                    <span className="text-[11px] font-bold text-primary uppercase">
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
                      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 border border-primary/25 transition-colors cursor-pointer shadow-2xs"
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
                            <div className="text-slate-700">
                              <ExpandableText
                                text={fb.comment}
                                modalTitle={`ความเห็นจาก ${fb.reviewer?.name || "อาจารย์ผู้ตรวจ"}`}
                                previewChars={160}
                                maxLines={3}
                                className="text-xs text-ink-secondary leading-relaxed"
                              />
                            </div>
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
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${isSubmitted
                      ? "bg-white border-slate-200 shadow-2xs"
                      : "bg-slate-50/50 border-slate-200/80 text-slate-400"
                    }`}
                >
                  <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-bold text-primary">
                        สัปดาห์ที่ {sched.weekNumber}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sub?.isLate && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            ส่งล่าช้า
                          </span>
                        )}
                        {renderStatusBadge(sub?.status)}
                      </div>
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
                          className="px-2 py-1 rounded text-[11px] font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                        >
                          ดูตัวอย่าง
                        </button>
                        <a
                          href={sub.filePath}
                          download={sub.fileName}
                          className="px-2 py-1 rounded text-[11px] font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline"
                        >
                          ดาวน์โหลด
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Content 3: Course Assignments */}
      {activeTab === "ASSIGNMENTS" && (
        <div className="space-y-4">
          {assignments.length === 0 ? (
            <div className="p-8 text-center rounded-3xl bg-surface border border-hairline text-xs text-ink-muted">
              ยังไม่มีหัวข้อสอบย่อยในสาขาของโครงงานนี้
            </div>
          ) : (
            assignments.map((a: any) => {
              const sub = a.submissions?.[0] || null;
              const itemMap = new Map<string, any>(
                (sub?.items || []).map((it: any) => [it.slotId, it])
              );
              const badge =
                sub?.status === "APPROVED"
                  ? { label: "ผ่าน", cls: "bg-status-success-bg text-status-success-fg" }
                  : sub?.status === "SUBMITTED"
                  ? { label: "รอตรวจ", cls: "bg-status-info-bg text-status-info-fg" }
                  : sub?.status === "CHANGES_REQUESTED"
                  ? { label: "แก้ไข", cls: "bg-status-danger-bg text-status-danger-fg" }
                  : { label: "ยังไม่ส่ง", cls: "bg-status-warning-bg text-status-warning-fg" };

              return (
                <div
                  key={a.id}
                  className="p-5 rounded-3xl bg-surface border border-hairline shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-hairline">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-ink break-words">{a.title}</h4>
                      {a.dueDate && (
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          กำหนดส่ง: {new Date(a.dueDate).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })} น.
                        </p>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  {a.description && (
                    <ExpandableText
                      text={a.description}
                      modalTitle={`รายละเอียด: ${a.title}`}
                      previewChars={160}
                      maxLines={2}
                      className="text-xs text-ink-secondary leading-relaxed"
                    />
                  )}

                  {sub ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {a.slots?.map((slot: any) => {
                        const it = itemMap.get(slot.id);
                        return (
                          <div
                            key={slot.id}
                            className="p-3 rounded-2xl bg-canvas/50 border border-hairline space-y-1.5 text-xs"
                          >
                            <div className="font-semibold text-ink">{slot.label}</div>
                            {!it ? (
                              <span className="text-[11px] text-ink-muted">ไม่ได้แนบข้อมูล</span>
                            ) : slot.inputType === "LINK" && it.linkUrl ? (
                              <a
                                href={it.linkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline break-all"
                              >
                                <Link2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate max-w-[260px]">{it.linkUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : it.filePath ? (
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 min-w-0 text-ink-secondary">
                                  {slot.inputType === "PDF" ? (
                                    <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                  )}
                                  <span className="truncate">{it.fileName || "ไฟล์แนบ"}</span>
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewFile({
                                        filePath: it.filePath,
                                        fileName: it.fileName || slot.label,
                                        fileSize: it.fileSize,
                                        title: `${a.title} • ${slot.label}`,
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg text-[11px] font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                                  >
                                    ดูตัวอย่าง
                                  </button>
                                  <a
                                    href={`${it.filePath}?download=1`}
                                    download={it.fileName || "file"}
                                    className="px-2 py-1 rounded-lg text-[11px] font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline"
                                  >
                                    ดาวน์โหลด
                                  </a>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-canvas/50 border border-dashed border-hairline text-center text-xs text-ink-muted">
                      กลุ่มยังไม่ได้ส่งงานในหัวข้อนี้
                    </div>
                  )}

                  {sub?.reviewComment && (
                    <div className="p-3 rounded-2xl bg-canvas border border-hairline text-xs space-y-1">
                      <strong className="text-ink block">
                        ความเห็นอาจารย์ประจำวิชา{sub.reviewedBy?.name ? ` (${sub.reviewedBy.name})` : ""}:
                      </strong>
                      <ExpandableText
                        text={sub.reviewComment}
                        modalTitle={`ความเห็นสอบย่อย: ${a.title}`}
                        previewChars={150}
                        maxLines={3}
                        className="text-xs text-ink-secondary leading-relaxed"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab Content 4: Appendix Tasks */}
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
                      <span className="text-[11px] font-bold text-primary uppercase">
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
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/15 border border-primary/25 cursor-pointer"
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
      {previewFile &&
        (() => {
          const isPdf = Boolean(
            previewFile.filePath.toLowerCase().split("?")[0].endsWith(".pdf") ||
            previewFile.fileName?.toLowerCase().endsWith(".pdf")
          );
          const isImage = Boolean(
            /\.(png|jpe?g|webp)(\?|$)/i.test(previewFile.filePath) ||
            /\.(png|jpe?g|webp)$/i.test(previewFile.fileName || "")
          );
          return (
            <div
              onClick={() => setPreviewFile(null)}
              className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`bg-surface rounded-3xl shadow-2xl w-full max-w-4xl ${isPdf ? "h-[88vh] sm:h-[86vh]" : "max-h-[90vh]"
                  } flex flex-col overflow-hidden border border-hairline`}
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-hairline bg-surface shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-ink truncate max-w-md">
                        {previewFile.fileName}
                      </h4>
                      <p className="text-[11px] text-ink-muted truncate">
                        {previewFile.title}{" "}
                        {previewFile.fileSize
                          ? `• ${(previewFile.fileSize / 1024 / 1024).toFixed(2)} MB`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <a
                      href={previewFile.filePath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                      title="เปิดในแท็บใหม่"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">แท็บใหม่</span>
                    </a>
                    <a
                      href={previewFile.filePath}
                      download={previewFile.fileName}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                      title="ดาวน์โหลด"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">ดาวน์โหลด</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(null)}
                      className="p-1.5 text-ink-muted hover:text-ink hover:bg-canvas rounded-lg transition-colors cursor-pointer"
                      title="ปิดหน้าต่าง"
                      aria-label="ปิดหน้าต่าง"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Modal Body */}
                {isPdf ? (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <PdfDocumentViewer
                      key={previewFile.filePath}
                      url={previewFile.filePath}
                      title={previewFile.fileName}
                      showBuiltInControls
                    />
                  </div>
                ) : isImage ? (
                  <div className="flex-1 overflow-auto p-4 bg-canvas flex items-center justify-center min-h-[380px]">
                    <img
                      src={previewFile.filePath}
                      alt={previewFile.fileName}
                      className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-sm"
                    />
                  </div>
                ) : (
                  <div className="flex-1 p-4 bg-slate-100 overflow-auto flex items-center justify-center min-h-[420px]">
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
                        className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-primary hover:bg-primary-hover shadow-sm transition-all"
                      >
                        <Download className="w-4 h-4" />
                        <span>ดาวน์โหลดไฟล์เพื่อเปิดใน Word</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </div>
  );
}

