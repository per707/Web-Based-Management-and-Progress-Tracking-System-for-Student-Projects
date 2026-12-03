"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  MessageSquare,
  Clock,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  History,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";

interface FeedbackItem {
  id: string;
  reviewerId?: string | null;
  reviewer?: {
    name: string;
    role: string;
  } | null;
  reviewerTier: number; // 1 = Advisor, 2 = Course Instructor
  action: string; // "APPROVE" | "REQUEST_CHANGES"
  comment: string;
  createdAt: Date | string;
}

interface StickyFeedbackProps {
  feedbacks: FeedbackItem[];
  emptyLabel?: string;
  submissionStatus?: string;
}

export function StickyFeedback({
  feedbacks,
  emptyLabel = "ยังไม่มีคำสั่งแก้ไขหรือข้อเสนอแนะในงานนี้",
  submissionStatus,
}: StickyFeedbackProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [expandedLatest, setExpandedLatest] = useState(false);

  // Guarantee descending sort (newest first)
  const sortedFeedbacks = [...(feedbacks || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const totalCount = sortedFeedbacks.length;
  const latestFeedback = sortedFeedbacks[0];
  const latestComment = (latestFeedback?.comment || "").trim();
  const isLatestLong =
    latestComment.length > 220 || latestComment.split("\n").length > 4;

  useEffect(() => {
    if (!historyOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHistoryOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [historyOpen]);

  const formatDateTime = (val: Date | string) =>
    `${new Date(val).toLocaleString("th-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    })} น.`;

  return (
    <>
      <div className="bg-surface border border-hairline rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-5 space-y-4">
          {/* Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-primary shrink-0" />
              <h4 className="text-sm font-bold text-ink">
                ความเห็นจากอาจารย์ผู้ตรวจ
              </h4>
            </div>

            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-canvas text-ink-secondary">
              {totalCount > 0 ? `ตรวจแล้ว ${totalCount} ครั้ง` : "ยังไม่มีผลตรวจ"}
            </span>
          </div>

          {/* Mini 2-Step Review Status Strip (shown right after submission) */}
          {(submissionStatus === "SUBMITTED_TIER1" ||
            submissionStatus === "SUBMITTED_TIER2" ||
            submissionStatus === "APPROVED") && (
            <div className="px-3.5 py-2.5 rounded-xl bg-canvas/70 border border-hairline/80 flex items-center gap-2 text-[11px]">
              {/* Step 1: Advisor */}
              <span className="inline-flex items-center gap-1.5 shrink-0">
                {submissionStatus === "SUBMITTED_TIER1" ? (
                  <>
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                    </span>
                    <span className="font-semibold text-amber-800">
                      รอที่ปรึกษาตรวจ
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-emerald-700">
                      ที่ปรึกษาเห็นชอบ
                    </span>
                  </>
                )}
              </span>

              <span
                className={`flex-1 h-px min-w-[16px] ${
                  submissionStatus === "SUBMITTED_TIER1"
                    ? "bg-slate-200"
                    : "bg-emerald-300"
                }`}
              />

              {/* Step 2: Instructor */}
              <span className="inline-flex items-center gap-1.5 shrink-0">
                {submissionStatus === "SUBMITTED_TIER1" ? (
                  <>
                    <span className="w-2 h-2 rounded-full border border-slate-300 bg-white shrink-0" />
                    <span className="text-ink-muted">ประจำวิชา</span>
                  </>
                ) : submissionStatus === "SUBMITTED_TIER2" ? (
                  <>
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                    </span>
                    <span className="font-semibold text-blue-700">
                      รอประจำวิชาอนุมัติ
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-emerald-700">
                      ประจำวิชาอนุมัติแล้ว
                    </span>
                  </>
                )}
              </span>
            </div>
          )}

          {/* Empty vs Latest Feedback Only */}
          {totalCount === 0 ? (
            <div className="py-6 px-4 rounded-xl bg-canvas/70 text-center text-xs text-ink-muted">
              <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
                <MessageSquare className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <p>{emptyLabel}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div
                className={`border-l-4 rounded-r-xl p-4 space-y-2.5 ${
                  latestFeedback.action === "APPROVE"
                    ? "border-l-emerald-500 bg-emerald-50/45"
                    : "border-l-rose-500 bg-rose-50/45"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        latestFeedback.action === "APPROVE"
                          ? "bg-emerald-600 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {latestFeedback.action === "APPROVE" ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>อนุมัติผ่าน</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3" />
                          <span>มีจุดที่ต้องแก้ไข</span>
                        </>
                      )}
                    </span>

                    <span className="text-xs font-bold text-ink">
                      {latestFeedback.reviewer?.name || "อาจารย์ผู้ตรวจ"}
                    </span>
                  </div>

                  <span className="text-[11px] text-ink-muted flex items-center gap-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{formatDateTime(latestFeedback.createdAt)}</span>
                  </span>
                </div>

                <p className="text-[11px] font-medium text-ink-muted">
                  {latestFeedback.reviewerTier === 1
                    ? "อาจารย์ที่ปรึกษา"
                    : "อาจารย์ประจำวิชา"}
                </p>

                <div className="space-y-1.5">
                  <p
                    className={`text-xs sm:text-sm text-ink leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${
                      !expandedLatest && isLatestLong ? "line-clamp-4" : ""
                    }`}
                  >
                    {latestComment || "(ไม่มีข้อความระบุเพิ่มเติม)"}
                  </p>
                  {isLatestLong && (
                    <button
                      type="button"
                      onClick={() => setExpandedLatest((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover transition"
                    >
                      <span>{expandedLatest ? "ย่อลง" : "อ่านทั้งหมด"}</span>
                      {expandedLatest ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {totalCount > 1 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface hover:bg-canvas border border-hairline text-xs font-semibold text-ink-secondary transition"
                >
                  <span className="flex items-center gap-2">
                    <History className="w-4 h-4 text-ink-muted" />
                    <span>ดูประวัติการตรวจทั้งหมด ({totalCount} รอบ)</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-ink-muted" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Flush muted footer bar (hidden once approved) */}
        {submissionStatus !== "APPROVED" && (
          <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100">
            <p className="text-[11px] text-ink-muted leading-relaxed">
              แก้ไขไฟล์ตามคำแนะนำแล้วอัปโหลดส่งทับในกล่องเดิม (ระบบไม่มีช่องแชตโต้ตอบ)
            </p>
          </div>
        )}
      </div>

      {/* Adaptive History Overlay: Mobile Full-Screen Sheet / PC Side Drawer */}
      {historyOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={() => setHistoryOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="ประวัติการตรวจงานทั้งหมด"
            className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-[2px] flex justify-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md h-full bg-surface sm:border-l border-hairline shadow-2xl flex flex-col animate-in fade-in sm:slide-in-from-right duration-200"
            >
              <div className="px-5 py-4 border-b border-hairline bg-surface flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <History className="w-4 h-4 text-primary shrink-0" />
                  <h4 className="text-sm font-bold text-ink truncate">
                    ประวัติการตรวจทั้งหมด ({totalCount} รอบ)
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  aria-label="ปิดประวัติการตรวจ"
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-canvas transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                {sortedFeedbacks.map((item, idx) => {
                  const isApproved = item.action === "APPROVE";
                  const roundNumber = totalCount - idx;
                  const isLatest = idx === 0;
                  const isLast = idx === sortedFeedbacks.length - 1;

                  return (
                    <div
                      key={item.id || idx}
                      className="relative pl-6 pb-6 last:pb-1 space-y-2 text-xs"
                    >
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[5px] top-3 bottom-0 w-px bg-slate-200"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full ring-4 ring-surface ${
                          isApproved ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-canvas text-ink-secondary">
                            รอบที่ {roundNumber}
                            {isLatest ? " (ล่าสุด)" : ""}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              isApproved
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {isApproved ? "✓ อนุมัติผ่าน" : "✕ ส่งกลับแก้ไข"}
                          </span>
                        </div>

                        <span className="text-[11px] text-ink-muted flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatDateTime(item.createdAt)}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <strong className="text-ink">
                          {item.reviewer?.name || "อาจารย์ผู้ตรวจ"}
                        </strong>
                        <span className="text-[11px] text-ink-muted">
                          •{" "}
                          {item.reviewerTier === 1
                            ? "อาจารย์ที่ปรึกษา"
                            : "อาจารย์ประจำวิชา"}
                        </span>
                      </div>

                      <p
                        className={`text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] p-3 rounded-xl ${
                          isApproved
                            ? "bg-emerald-50/55 text-ink"
                            : "bg-rose-50/65 text-ink"
                        }`}
                      >
                        {item.comment || "(ไม่มีข้อความระบุเพิ่มเติม)"}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
