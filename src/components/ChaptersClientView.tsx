"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, AlertCircle, Lock } from "lucide-react";
import { SubmissionBox } from "@/components/SubmissionBox";
import { StickyFeedback } from "@/components/StickyFeedback";
import { ChapterWorkspaceItem } from "@/lib/chaptersLoader";

interface ChaptersClientViewProps {
  chapters: ChapterWorkspaceItem[];
  groupId: string;
  userRole: string;
  initialCode: string;
}

type ChapterVisualKind = "approved" | "waiting" | "revision" | "ready" | "locked";

function getChapterVisual(item: ChapterWorkspaceItem): {
  kind: ChapterVisualKind;
  ringColor: string;
  dotClass: string;
  pillIdleClass: string;
  pillActiveClass: string;
  shortStatus: string;
} {
  const { taskStatus } = item;

  if (!taskStatus.isUnlocked) {
    return {
      kind: "locked",
      ringColor: "#e2e8f0",
      dotClass: "bg-slate-300",
      pillIdleClass:
        "bg-canvas/70 text-ink-muted border-hairline hover:bg-surface-tonal opacity-80",
      pillActiveClass:
        "bg-slate-700 text-white border-slate-700 shadow-xs",
      shortStatus: "ยังไม่ปลดล็อก",
    };
  }

  if (taskStatus.status === "APPROVED") {
    return {
      kind: "approved",
      ringColor: "#10b981",
      dotClass: "bg-emerald-500",
      pillIdleClass:
        "bg-emerald-50/75 text-emerald-800 border-emerald-200 hover:bg-emerald-100/75",
      pillActiveClass:
        "bg-emerald-600 text-white border-emerald-600 shadow-xs",
      shortStatus: "ผ่านแล้ว",
    };
  }

  if (
    taskStatus.status === "CHANGES_REQUESTED_TIER1" ||
    taskStatus.status === "CHANGES_REQUESTED_TIER2"
  ) {
    return {
      kind: "revision",
      ringColor: "#f43f5e",
      dotClass: "bg-rose-500",
      pillIdleClass:
        "bg-rose-50/80 text-rose-800 border-rose-200 hover:bg-rose-100/80",
      pillActiveClass:
        "bg-rose-600 text-white border-rose-600 shadow-xs",
      shortStatus: "ต้องแก้ไข",
    };
  }

  if (
    taskStatus.status === "SUBMITTED_TIER1" ||
    taskStatus.status === "SUBMITTED_TIER2"
  ) {
    return {
      kind: "waiting",
      ringColor: "#0ea5e9",
      dotClass: "bg-sky-500",
      pillIdleClass:
        "bg-sky-50/80 text-sky-800 border-sky-200 hover:bg-sky-100/80",
      pillActiveClass:
        "bg-sky-600 text-white border-sky-600 shadow-xs",
      shortStatus: "รอตรวจ",
    };
  }

  return {
    kind: "ready",
    ringColor: "#f59e0b",
    dotClass: "bg-amber-500",
    pillIdleClass:
      "bg-amber-50/75 text-amber-900 border-amber-200 hover:bg-amber-100/75",
    pillActiveClass:
      "bg-primary text-white border-primary shadow-xs",
    shortStatus: "พร้อมส่ง",
  };
}

export function ChaptersClientView({
  chapters,
  groupId,
  userRole,
  initialCode,
}: ChaptersClientViewProps) {
  const [selectedCode, setSelectedCode] = useState<string>(
    chapters.some((c) => c.task.code === initialCode)
      ? initialCode
      : chapters[0]?.task.code || "CH1"
  );

  const selectedItem =
    chapters.find((c) => c.task.code === selectedCode) || chapters[0];

  if (!selectedItem) {
    return (
      <div className="bg-surface border border-hairline rounded-3xl p-8 text-center text-xs text-ink-muted">
        ยังไม่มีรายการเล่มรายงานในระบบ
      </div>
    );
  }

  const approvedCount = chapters.filter(
    (c) => c.taskStatus.status === "APPROVED"
  ).length;
  const totalCount = chapters.length || 5;

  // Compact 5-segment progress ring
  const ringSize = 52;
  const ringCenter = ringSize / 2;
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const baseStrokeWidth = 3.5;
  const segmentGap = 3.5;
  const segmentArcLen = Math.max(
    4,
    ringCircumference / Math.max(1, totalCount) - baseStrokeWidth - segmentGap
  );

  const handleSelectChapter = (code: string) => {
    setSelectedCode(code);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/chapters/${code}`);
    }
  };

  const needsRevision =
    selectedItem.submission?.status === "CHANGES_REQUESTED_TIER1" ||
    selectedItem.submission?.status === "CHANGES_REQUESTED_TIER2";

  const selectedShortTitle = selectedItem.task.title.includes(":")
    ? selectedItem.task.title.split(":")[1]?.trim() || selectedItem.task.title
    : selectedItem.task.title;

  return (
    <div className="space-y-5">
      {/* Header + 5-Segment Ring */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับสู่หน้าหลัก</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              เล่มรายงานโครงงาน
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
              บทที่ 1–5
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            จัดทำเล่มรายงาน ({totalCount} บท)
          </h2>
          <p className="text-xs text-ink-muted">
            อัปโหลดไฟล์ .pdf หรือ .docx เรียงตามลำดับบท (ตรวจ 2 ลำดับขั้น: ที่ปรึกษา → ประจำวิชา ไม่ต้องลงนามดิจิทัล)
          </p>
        </div>

        {/* Summary Ring Card */}
        <div className="bg-surface border border-hairline rounded-2xl px-4 py-2.5 flex items-center gap-3 self-start sm:self-auto shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="relative w-[52px] h-[52px] shrink-0 flex items-center justify-center">
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              aria-hidden="true"
            >
              {chapters.map((item, idx) => {
                const vis = getChapterVisual(item);
                const angle = -90 + (idx * 360) / Math.max(1, totalCount);
                const isSel = item.task.code === selectedItem.task.code;
                return (
                  <circle
                    key={item.task.id}
                    cx={ringCenter}
                    cy={ringCenter}
                    r={ringRadius}
                    fill="none"
                    stroke={vis.ringColor}
                    strokeWidth={isSel ? 4.4 : baseStrokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={`${segmentArcLen} ${ringCircumference}`}
                    transform={`rotate(${angle} ${ringCenter} ${ringCenter})`}
                    className="transition-[stroke,stroke-width] duration-200"
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-xs font-extrabold text-ink tabular-nums">
                {approvedCount}/{totalCount}
              </span>
            </div>
          </div>
          <div className="text-xs">
            <div className="font-bold text-ink">ผ่านแล้ว {approvedCount}/{totalCount} บท</div>
            <div className="text-[11px] text-ink-muted mt-0.5">
              กำลังดู: บทที่ {selectedItem.task.sequence}
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Chapter Selector Pills (5 Chapters in One Place) */}
      <div className="bg-surface border border-hairline rounded-2xl p-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {chapters.map((item) => {
            const isSel = item.task.code === selectedItem.task.code;
            const vis = getChapterVisual(item);
            const cleanName = item.task.title.includes(":")
              ? item.task.title.split(":")[1]?.trim() || item.task.title
              : item.task.title;

            return (
              <button
                key={item.task.id}
                type="button"
                onClick={() => handleSelectChapter(item.task.code)}
                className={`text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isSel ? vis.pillActiveClass : vis.pillIdleClass
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    isSel
                      ? "bg-white/20 text-white"
                      : "bg-surface text-ink border border-hairline"
                  }`}
                >
                  {vis.kind === "approved" && !isSel ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : vis.kind === "locked" && !isSel ? (
                    <Lock className="w-3 h-3 text-ink-muted" />
                  ) : (
                    item.task.sequence
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold leading-tight">
                      บทที่ {item.task.sequence}
                    </span>
                    {!isSel && (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${vis.dotClass}`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div
                    className={`text-[11px] truncate mt-0.5 ${
                      isSel ? "text-white/90 font-medium" : "opacity-85"
                    }`}
                  >
                    {cleanName}
                  </div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 flex items-center gap-1 ${
                      isSel ? "text-white/95" : "opacity-80"
                    }`}
                  >
                    {vis.kind === "waiting" && <Clock className="w-2.5 h-2.5 shrink-0" />}
                    {vis.kind === "revision" && <AlertCircle className="w-2.5 h-2.5 shrink-0" />}
                    <span className="truncate">{vis.shortStatus}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Chapter Header */}
      <div className="bg-surface border border-hairline rounded-2xl px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold text-primary uppercase">
              บทที่ {selectedItem.task.sequence} จาก {totalCount}
            </span>
            <h3 className="text-lg font-bold text-ink mt-0.5">{selectedShortTitle}</h3>
            {selectedItem.task.description && (
              <p className="text-xs text-ink-muted mt-0.5 max-w-3xl">
                {selectedItem.task.description}
              </p>
            )}
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${selectedItem.taskStatus.colorClass}`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${selectedItem.taskStatus.dotColorClass}`}
            />
            {selectedItem.taskStatus.label}
          </span>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-7 ${
            needsRevision ? "order-2 lg:order-1" : "order-1"
          }`}
        >
          <SubmissionBox
            key={selectedItem.task.id}
            taskId={selectedItem.task.id}
            groupId={groupId}
            taskTitle={`ส่งไฟล์บทที่ ${selectedItem.task.sequence}`}
            isUnlocked={selectedItem.taskStatus.isUnlocked}
            lockReason={selectedItem.taskStatus.reason}
            currentSubmission={selectedItem.submission}
            userRole={userRole}
          />
        </div>

        <div
          className={`lg:col-span-5 lg:sticky lg:top-6 ${
            needsRevision ? "order-1 lg:order-2" : "order-2"
          }`}
        >
          <StickyFeedback
            key={`fb-${selectedItem.task.id}`}
            feedbacks={selectedItem.submission?.feedbacks || []}
            submissionStatus={selectedItem.submission?.status}
          />
        </div>
      </div>
    </div>
  );
}
