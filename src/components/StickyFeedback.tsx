"use client";

import { useState } from "react";
import {
  Pin,
  MessageSquare,
  Clock,
  ChevronDown,
  ChevronUp,
  History,
  AlertCircle,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

interface FeedbackItem {
  id: string;
  reviewerId: string;
  reviewer: {
    name: string;
    role: string;
  };
  reviewerTier: number; // 1 = Advisor, 2 = Course Instructor
  action: string; // "APPROVE" | "REQUEST_CHANGES"
  comment: string;
  createdAt: Date | string;
}

interface StickyFeedbackProps {
  feedbacks: FeedbackItem[];
}

export function StickyFeedback({ feedbacks }: StickyFeedbackProps) {
  const [showHistory, setShowHistory] = useState(false);

  // Guarantee descending sort (newest first)
  const sortedFeedbacks = [...(feedbacks || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const totalCount = sortedFeedbacks.length;
  const latestFeedback = sortedFeedbacks[0];
  const previousFeedbacks = sortedFeedbacks.slice(1);

  return (
    <div className="bg-amber-50/60 border border-amber-200/90 rounded-2xl p-5 md:p-6 shadow-sm relative overflow-hidden">
      {/* Top Header: Sticky Tape style */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-amber-200/70 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center shadow-xs">
            <Pin className="w-4 h-4 rotate-45" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
              กระดาษแปะหน้ากล่อง (Sticky Feedback)
            </h4>
            <p className="text-xs text-amber-800/80">
              ประวัติคำสั่งแก้ไขและคำแนะนำจากอาจารย์ผู้ตรวจ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200/80">
            ตรวจแล้ว {totalCount} ครั้ง
          </span>
        </div>
      </div>

      {/* Rules Notice for Students */}
      <div className="mb-4 p-3 rounded-xl bg-white/80 border border-amber-200/70 text-xs text-amber-900 flex items-start gap-2 shadow-2xs">
        <MessageSquare className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-amber-950">ข้อปฏิบัติ:</strong>{" "}
          นักศึกษามีหน้าที่อ่านคำสั่งแก้ในกล่องนี้ แล้วนำไปแก้ไขในไฟล์เอกสาร จากนั้นนำไฟล์ใหม่มาอัปโหลดใส่ทับในกล่องเดิม{" "}
          <span className="text-amber-700 font-medium">(ระบบไม่มีช่องสำหรับแชตโต้ตอบ)</span>
        </p>
      </div>

      {/* Case 0: Empty */}
      {totalCount === 0 ? (
        <div className="text-center py-8 px-4 rounded-xl border border-dashed border-amber-200 bg-white/40 text-amber-700/70 text-xs">
          ยังไม่มีคำสั่งแก้ไขหรือคำแนะนำในงานนี้
        </div>
      ) : (
        <div className="space-y-4">
          {/* Section 1: Latest Feedback (เด่นชัดที่สุด - Active Focus) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                คำสั่งตรวจล่าสุด (ต้องดำเนินการตามนี้)
              </span>
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(latestFeedback.createdAt).toLocaleString("th-TH", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>

            <div
              className={`p-4 md:p-5 rounded-2xl border transition-all shadow-xs ${
                latestFeedback.action === "APPROVE"
                  ? "border-emerald-300 bg-emerald-50/50"
                  : "border-rose-300 bg-rose-50/40 ring-1 ring-rose-200/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      latestFeedback.action === "APPROVE"
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {latestFeedback.action === "APPROVE" ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติผ่าน
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" /> มีจุดที่ต้องแก้ไข
                      </>
                    )}
                  </span>

                  <span className="text-xs font-bold text-slate-800">
                    {latestFeedback.reviewer?.name}
                  </span>

                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium">
                    {latestFeedback.reviewerTier === 1
                      ? "อาจารย์ที่ปรึกษา (การพิจารณาขั้นต้น)"
                      : "อาจารย์ประจำวิชา (การอนุมัติขั้นสุดท้าย)"}
                  </span>
                </div>
              </div>

              {/* Feedback Comment Body */}
              <div className="text-xs md:text-sm text-slate-800 font-medium leading-relaxed bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs whitespace-pre-wrap">
                {latestFeedback.comment || "(ไม่มีข้อความระบุเพิ่มเติม)"}
              </div>
            </div>
          </div>

          {/* Section 2: Previous Feedbacks Accordion (พับเก็บประวัติการสั่งแก้รอบก่อนๆ) */}
          {previousFeedbacks.length > 0 && (
            <div className="pt-2 border-t border-amber-200/60">
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-white/70 hover:bg-white border border-amber-200/80 text-xs font-bold text-slate-700 hover:text-indigo-600 transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <span>
                    ดูประวัติการตรวจรอบก่อนหน้า ({previousFeedbacks.length} ครั้งที่ผ่านมา)
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                  <span>{showHistory ? "ย่อเก็บ" : "คลิกเพื่อดู"}</span>
                  {showHistory ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </div>
              </button>

              {/* Collapsed List with Scrollable container */}
              {showHistory && (
                <div className="mt-3 space-y-3 max-h-80 overflow-y-auto pr-1">
                  {previousFeedbacks.map((item, idx) => {
                    const isApproved = item.action === "APPROVE";
                    const roundNumber = totalCount - (idx + 1);
                    const dateStr = new Date(item.createdAt).toLocaleString("th-TH", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    });

                    return (
                      <div
                        key={item.id || idx}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white/95 text-xs shadow-2xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              รอบที่ {roundNumber}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                isApproved
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {isApproved ? "✓ อนุมัติ" : "✕ ส่งกลับแก้ไข"}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {item.reviewer?.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 border border-slate-100 text-slate-500">
                              {item.reviewerTier === 1 ? "อาจารย์ที่ปรึกษา" : "อาจารย์ประจำวิชา"}
                            </span>
                          </div>

                          <span className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {dateStr}
                          </span>
                        </div>

                        <div className="text-slate-600 leading-relaxed bg-slate-50/70 p-2.5 rounded-lg border border-slate-100 whitespace-pre-wrap">
                          {item.comment}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
