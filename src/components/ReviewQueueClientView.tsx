"use client";

import { useState } from "react";
import { ReviewCard } from "@/components/ReviewCard";
import { ClipboardList, ShieldCheck, BookOpen, Calendar, Layers } from "lucide-react";

interface ReviewQueueClientViewProps {
  submissions: any[];
  currentTier: 1 | 2;
  signerName?: string;
  serverNowMs?: number;
  tierTitle: string;
  tierSubtitle: string;
  tierTag: string;
  themeColor: "purple" | "blue";
}

export function ReviewQueueClientView({
  submissions = [],
  currentTier,
  signerName = "",
  serverNowMs,
  tierTitle,
  tierSubtitle,
  tierTag,
  themeColor,
}: ReviewQueueClientViewProps) {
  const [filter, setFilter] = useState<"ALL" | "CHAPTERS" | "TK2" | "APPENDIX">("ALL");

  const chaptersSubs = submissions.filter(
    (s) => s.task?.category?.code === "CHAPTERS" || s.task?.code?.startsWith("CH")
  );
  const tk2Subs = submissions.filter(
    (s) => s.task?.code === "TK2" || s.task?.category?.code === "TK_FORMS"
  );
  const appendixSubs = submissions.filter(
    (s) => s.task?.category?.code === "APPENDIX" || s.task?.code?.startsWith("APP")
  );

  const filteredSubmissions = submissions.filter((s) => {
    if (filter === "CHAPTERS") {
      return s.task?.category?.code === "CHAPTERS" || s.task?.code?.startsWith("CH");
    }
    if (filter === "TK2") {
      return s.task?.code === "TK2" || s.task?.category?.code === "TK_FORMS";
    }
    if (filter === "APPENDIX") {
      return s.task?.category?.code === "APPENDIX" || s.task?.code?.startsWith("APP");
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              themeColor === "purple" ? "bg-purple-600" : "bg-blue-600"
            }`}
          />
          <span
            className={`text-xs font-bold uppercase tracking-wider ${
              themeColor === "purple" ? "text-purple-700" : "text-blue-700"
            }`}
          >
            {tierTag}
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          {tierTitle}
        </h2>
        <p className="text-xs text-slate-500 mt-1">{tierSubtitle}</p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-2 rounded-2xl shadow-xs">
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`px-3.5 py-1.5 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 ${
              filter === "ALL"
                ? themeColor === "purple"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            คิวทั้งหมด ({submissions.length})
          </button>

          <button
            type="button"
            onClick={() => setFilter("CHAPTERS")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 ${
              filter === "CHAPTERS"
                ? themeColor === "purple"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>เฉพาะบทที่ 1–5 ({chaptersSubs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilter("TK2")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 ${
              filter === "TK2"
                ? themeColor === "purple"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>เฉพาะ ทค.2 รายสัปดาห์ ({tk2Subs.length})</span>
          </button>

          {appendixSubs.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter("APPENDIX")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 ${
                filter === "APPENDIX"
                  ? themeColor === "purple"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>เอกสารส่วนประกอบเล่ม ({appendixSubs.length})</span>
            </button>
          )}
        </div>

        <span className="text-xs text-slate-500 px-2 font-medium">
          แสดง {filteredSubmissions.length} จาก {submissions.length} รายการ
        </span>
      </div>

      {/* Submissions List */}
      {filteredSubmissions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 ${
              themeColor === "purple" ? "bg-purple-50 text-purple-600" : "bg-blue-50 text-blue-600"
            }`}
          >
            {themeColor === "purple" ? (
              <ClipboardList className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6" />
            )}
          </div>
          <h3 className="text-base font-bold text-slate-800 mb-1">
            ไม่มีงานค้างตรวจในหมวดหมู่นี้
          </h3>
          <p className="text-xs text-slate-500">
            {submissions.length === 0
              ? "งานทั้งหมดได้รับการตรวจเรียบร้อยแล้ว หรือยังไม่มีกลุ่มใดกดส่งงานเข้ามา"
              : "ไม่มีงานในหมวดที่คุณเลือก ลองกดแท็บ 'คิวทั้งหมด' เพื่อดูรายการอื่น"}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSubmissions.map((sub) => (
            <ReviewCard
              key={sub.id}
              submission={sub}
              currentTier={currentTier}
              signerName={signerName}
              serverNowMs={serverNowMs}
            />
          ))}
        </div>
      )}
    </div>
  );
}

