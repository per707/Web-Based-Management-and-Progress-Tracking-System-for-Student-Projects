"use client";

import { useEffect, useRef, useState } from "react";
import { SubmissionBox } from "./SubmissionBox";
import { StickyFeedback } from "./StickyFeedback";
import {
  computeTk2WeekTiming,
  Tk2WeekTimingResult,
} from "@/lib/tk2Deadline";
import { Calendar, ChevronDown, RotateCcw } from "lucide-react";

const THAI_DATE_FORMATTER = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

function toMs(d: Date | string): number {
  return new Date(d).getTime();
}

function isWithinRange(nowMs: number, start: Date | string, end: Date | string): boolean {
  const s = toMs(start);
  const e = toMs(end);
  return !Number.isNaN(s) && !Number.isNaN(e) && s <= e && nowMs >= s && nowMs <= e;
}

function formatThaiDate(d: Date | string): string {
  return THAI_DATE_FORMATTER.format(new Date(d));
}

interface Tk2ClientViewProps {
  taskId: string;
  groupId: string;
  userRole: string;
  isDefensePassed: boolean;
  defensePassedAtIso?: string | null;
  totalWeeks?: number;
  trackLabel?: string;
  schedules: any[];
  submissionsByWeek: Record<number, any>;
  serverNowMs?: number;
}

type WeekStatusKind = "approved" | "waiting" | "missing" | "revision" | "locked";

interface WeekVisual {
  kind: WeekStatusKind;
  isRevision: boolean;
  ringColor: string;
  circleIdleClass: string;
  circleSelectedClass: string;
  badgeClass: string;
  label: string;
}

function getWeekStatusVisual(params: {
  submission: any;
  isCurrent: boolean;
  isFutureWeek: boolean;
  timing: Tk2WeekTimingResult;
}): WeekVisual {
  const { submission, isCurrent, isFutureWeek, timing } = params;
  const st = submission?.status;

  if (st === "APPROVED") {
    return {
      kind: "approved",
      isRevision: false,
      ringColor: "#10b981",
      circleIdleClass:
        "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100",
      circleSelectedClass:
        "bg-emerald-600 text-white border-emerald-600 ring-4 ring-emerald-500/20 shadow-xs",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      label: timing.isLateForDisplay ? "ผ่านแล้ว · ส่งล่าช้า" : "ผ่านแล้ว",
    };
  }

  if (st === "SUBMITTED_TIER1" || st === "SUBMITTED_TIER2") {
    return {
      kind: "waiting",
      isRevision: false,
      ringColor: "#0ea5e9",
      circleIdleClass:
        "bg-sky-50 text-sky-700 border-sky-300 hover:bg-sky-100",
      circleSelectedClass:
        "bg-sky-600 text-white border-sky-600 ring-4 ring-sky-500/20 shadow-xs",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      label: timing.isLateForDisplay ? "รอตรวจ · ส่งล่าช้า" : "รอตรวจ",
    };
  }

  if (isFutureWeek) {
    return {
      kind: "locked",
      isRevision: false,
      ringColor: "#e2e8f0",
      circleIdleClass:
        "bg-slate-100 text-slate-400 border-slate-200/80 opacity-80 hover:opacity-100",
      circleSelectedClass:
        "bg-slate-600 text-white border-slate-600 ring-4 ring-slate-400/20 opacity-100 shadow-xs",
      badgeClass: "bg-slate-100 text-slate-500 border-slate-200",
      label: "ยังไม่เปิด",
    };
  }

  const isRevision =
    st === "CHANGES_REQUESTED_TIER1" || st === "CHANGES_REQUESTED_TIER2";

  if (isRevision) {
    return {
      kind: "revision",
      isRevision: true,
      ringColor: "#f43f5e",
      circleIdleClass:
        "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100",
      circleSelectedClass:
        "bg-rose-600 text-white border-rose-600 ring-4 ring-rose-500/20 shadow-xs",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      label: timing.isLateForDisplay ? "ต้องแก้ไข · ส่งล่าช้า" : "ต้องแก้ไข",
    };
  }

  if (timing.showOverdueNotSubmitted) {
    return {
      kind: "missing",
      isRevision: false,
      ringColor: "#f43f5e",
      circleIdleClass:
        "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100",
      circleSelectedClass:
        "bg-rose-600 text-white border-rose-600 ring-4 ring-rose-500/20 shadow-xs",
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      label: "ส่งล่าช้า",
    };
  }

  return {
    kind: "missing",
    isRevision: false,
    ringColor: "#f59e0b",
    circleIdleClass:
      "bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100",
    circleSelectedClass:
      "bg-amber-500 text-white border-amber-500 ring-4 ring-amber-500/20 shadow-xs",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    label: isCurrent ? "สัปดาห์นี้ · ยังไม่ส่ง" : "ยังไม่ส่ง",
  };
}

export function Tk2ClientView({
  taskId,
  groupId,
  userRole,
  isDefensePassed,
  defensePassedAtIso = null,
  totalWeeks = 18,
  trackLabel = "",
  schedules,
  submissionsByWeek,
  serverNowMs,
}: Tk2ClientViewProps) {
  const nowMs = serverNowMs ?? Date.now();

  const currentActiveSchedule =
    schedules.find((s) => isWithinRange(nowMs, s.startDate, s.endDate)) || schedules[0];

  const [selectedWeek, setSelectedWeek] = useState<number>(
    currentActiveSchedule?.weekNumber || 1
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const pillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsExpanded(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (pillRef.current && !pillRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isExpanded]);

  const effectiveTotalWeeks = schedules.length > 0 ? schedules.length : totalWeeks;
  const selectedSchedule = schedules.find((s) => s.weekNumber === selectedWeek);
  const currentSubmission = submissionsByWeek[selectedWeek] || null;

  const weekVisuals = schedules.map((s) => {
    const isCur = s.weekNumber === currentActiveSchedule?.weekNumber;
    const isFutureWeek = nowMs < toMs(s.startDate);
    const sub = submissionsByWeek[s.weekNumber];
    const timing = computeTk2WeekTiming({
      weekNumber: s.weekNumber,
      schedules,
      passedAt: defensePassedAtIso,
      submission: sub,
      nowMs,
    });
    return {
      schedule: s,
      isCur,
      timing,
      visual: getWeekStatusVisual({
        submission: sub,
        isCurrent: isCur,
        isFutureWeek,
        timing,
      }),
    };
  });

  const approvedCount = weekVisuals.filter(
    (w) => w.visual.kind === "approved"
  ).length;
  const waitingCount = weekVisuals.filter(
    (w) => w.visual.kind === "waiting"
  ).length;
  const missingCount = weekVisuals.filter(
    (w) => w.visual.kind === "missing"
  ).length;
  const revisionCount = weekVisuals.filter(
    (w) => w.visual.kind === "revision"
  ).length;
  const lockedCount = weekVisuals.filter(
    (w) => w.visual.kind === "locked"
  ).length;

  const isWeekCurrent =
    selectedSchedule?.weekNumber === currentActiveSchedule?.weekNumber;
  const isWeekFuture = selectedSchedule
    ? nowMs < toMs(selectedSchedule.startDate)
    : false;
  const isNotOnCurrentWeek =
    Boolean(currentActiveSchedule) &&
    selectedWeek !== currentActiveSchedule?.weekNumber;

  const selectedTiming = computeTk2WeekTiming({
    weekNumber: selectedWeek,
    schedules,
    passedAt: defensePassedAtIso,
    submission: currentSubmission,
    nowMs,
  });

  const selectedVisual = getWeekStatusVisual({
    submission: currentSubmission,
    isCurrent: isWeekCurrent,
    isFutureWeek: isWeekFuture,
    timing: selectedTiming,
  });

  const selectedLateBannerText =
    selectedTiming.showOverdueNotSubmitted
      ? `เลยกำหนดส่งของสัปดาห์นี้มาแล้ว ${selectedTiming.lateDays} วัน — ยังสามารถส่งรายงานได้ตามปกติ ระบบจะบันทึกเวลาส่งจริงให้อาจารย์พิจารณา`
      : selectedTiming.isSubmittedLate && currentSubmission?.status !== "APPROVED"
      ? `ส่งรายงานช้ากว่ากำหนด ${selectedTiming.lateDays} วัน — ระบบได้บันทึกเวลาส่งจริงให้อาจารย์พิจารณาแล้ว`
      : null;

  // Lock only if Topic Defense is not passed OR target week has not started yet.
  let isUnlocked = true;
  let lockReason = "";

  if (!isDefensePassed) {
    isUnlocked = false;
    lockReason =
      "ต้องผ่านการสอบนำเสนอหัวข้อ (ทค.1) ก่อนจึงจะสามารถส่ง ทค.2 ได้";
  } else if (isWeekFuture) {
    isUnlocked = false;
    lockReason = `ยังไม่ถึงกำหนดเวลาส่งของสัปดาห์ที่ ${selectedWeek} (จะเปิดให้ส่งวันที่ ${formatThaiDate(
      selectedSchedule.startDate
    )})`;
  }

  const needsRevision =
    currentSubmission?.status === "CHANGES_REQUESTED_TIER1" ||
    currentSubmission?.status === "CHANGES_REQUESTED_TIER2";

  // Segmented Status Ring geometry (50x50 SVG)
  const ringSize = 50;
  const ringCenter = ringSize / 2;
  const ringRadius = 20.5;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const baseStrokeWidth = 3;
  const segmentGap = effectiveTotalWeeks > 15 ? 1.8 : 2.1;
  const segmentArcLen = Math.max(
    0.9,
    ringCircumference / Math.max(1, effectiveTotalWeeks) -
      baseStrokeWidth -
      segmentGap
  );

  const handleSelectWeek = (weekNumber: number) => {
    setSelectedWeek(weekNumber);
    setIsExpanded(false);
  };

  return (
    <div className="space-y-5 relative">
      {/* Header + Right-Aligned Morphing Week Selector Pill on Desktop */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 relative z-30">
        {/* Compact Page Title Header */}
        <div className="px-0.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              แบบฟอร์ม ทค.2
            </span>
            {trackLabel && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {trackLabel}
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight mt-0.5">
            รายงานความก้าวหน้ารายสัปดาห์ ({effectiveTotalWeeks} สัปดาห์)
          </h2>
          <p className="text-xs text-ink-muted mt-1">
            ส่งรายงานตามสัปดาห์ที่เปิด ระบบจะบันทึกวัน–เวลาที่ส่งให้อาจารย์พิจารณา (ตรวจพิจารณา 2 ลำดับขั้น: ที่ปรึกษา → ประจำวิชา)
          </p>
        </div>

        {/* Fixed-height anchor keeps layout shift-free when pill expands */}
        <div className="relative h-[66px] w-full lg:w-[375px] shrink-0">
          <div
            ref={pillRef}
            className={`absolute top-0 left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:right-0 bg-surface/95 backdrop-blur-md border border-hairline transition-[width,box-shadow,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isExpanded
                ? "w-[min(94vw,430px)] sm:w-[min(94vw,460px)] lg:w-[440px] rounded-[28px] shadow-[0_22px_48px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5"
                : "w-[min(94vw,375px)] lg:w-[375px] rounded-[32px] shadow-[0_8px_24px_-10px_rgba(15,23,42,0.14)] hover:border-slate-300"
            }`}
          >
          {/* Collapsed / Persistent Pill Trigger */}
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={`เลือกสัปดาห์ ทค.2 (กำลังดูสัปดาห์ที่ ${selectedWeek} จาก ${effectiveTotalWeeks})`}
            onClick={() => setIsExpanded((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[28px]"
          >
            {/* Left: Segmented Status Ring + Selected/Total Number */}
            <div className="relative w-[50px] h-[50px] shrink-0 flex items-center justify-center">
              <svg
                width={ringSize}
                height={ringSize}
                viewBox={`0 0 ${ringSize} ${ringSize}`}
                aria-hidden="true"
              >
                {weekVisuals.map((item, idx) => {
                  const angle =
                    -90 + (idx * 360) / Math.max(1, effectiveTotalWeeks);
                  const isSel = item.schedule.weekNumber === selectedWeek;
                  return (
                    <circle
                      key={item.schedule.id}
                      cx={ringCenter}
                      cy={ringCenter}
                      r={ringRadius}
                      fill="none"
                      stroke={item.visual.ringColor}
                      strokeWidth={isSel ? 3.8 : baseStrokeWidth}
                      strokeLinecap="round"
                      strokeDasharray={`${segmentArcLen} ${ringCircumference}`}
                      transform={`rotate(${angle} ${ringCenter} ${ringCenter})`}
                      className="transition-[stroke,stroke-width] duration-300"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="flex items-baseline leading-none tabular-nums">
                  <span className="text-[13px] font-extrabold text-ink tracking-tight">
                    {selectedWeek}
                  </span>
                  <span className="text-[9px] font-semibold text-ink-muted">
                    /{effectiveTotalWeeks}
                  </span>
                </div>
              </div>
            </div>

            {/* Middle: Week Title + Date Range / Status */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-bold text-ink tracking-tight">
                  สัปดาห์ที่ {selectedWeek}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${selectedVisual.badgeClass}`}
                >
                  {selectedVisual.label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-ink-muted mt-0.5 truncate tabular-nums">
                {selectedSchedule ? (
                  <>
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {formatThaiDate(selectedSchedule.startDate)} –{" "}
                      {formatThaiDate(selectedSchedule.endDate)}
                    </span>
                    <span className="text-slate-300">·</span>
                  </>
                ) : null}
                <span className="font-medium text-ink-secondary shrink-0">
                  ผ่าน {approvedCount}/{effectiveTotalWeeks}
                </span>
              </div>
            </div>

            {/* Right: Revision alert badge (when collapsed) + Chevron */}
            <div className="flex items-center gap-1.5 shrink-0">
              {!isExpanded && revisionCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 tabular-nums">
                  แก้ {revisionCount}
                </span>
              )}
              <span className="w-7 h-7 rounded-full bg-canvas border border-hairline flex items-center justify-center text-ink-secondary">
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-300 ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                />
              </span>
            </div>
          </button>

          {/* Expandable Circular Week Grid (CSS Grid 0fr -> 1fr avoids collapse delay) */}
          <div
            aria-hidden={!isExpanded}
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isExpanded
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0 pointer-events-none"
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2.5 border-t border-hairline/80">
                <div
                  className={`grid ${
                    effectiveTotalWeeks > 15 ? "grid-cols-6" : "grid-cols-5"
                  } gap-x-2 gap-y-3.5 sm:gap-x-2.5 sm:gap-y-4 justify-items-center pt-1.5 pb-2.5`}
                >
                  {weekVisuals.map(({ schedule: s, isCur, visual }) => {
                    const isSelected = s.weekNumber === selectedWeek;
                    const dateLabel = `${formatThaiDate(
                      s.startDate
                    )} – ${formatThaiDate(s.endDate)}`;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        tabIndex={isExpanded ? 0 : -1}
                        onClick={() => handleSelectWeek(s.weekNumber)}
                        title={`สัปดาห์ที่ ${s.weekNumber} • ${visual.label} (${dateLabel})`}
                        aria-label={`สัปดาห์ที่ ${s.weekNumber} (${visual.label})`}
                        className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border font-bold text-xs tabular-nums flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                          isSelected
                            ? visual.circleSelectedClass
                            : visual.circleIdleClass
                        }`}
                      >
                        <span>{s.weekNumber}</span>
                        {isCur && (
                          <span
                            className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[9px] leading-none font-semibold px-1.5 py-0.5 rounded-full ring-2 ring-surface shadow-2xs pointer-events-none"
                            title="สัปดาห์ปัจจุบัน"
                          >
                            ตอนนี้
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Legend & Quick Return Footer */}
                <div className="mt-3 pt-2.5 border-t border-hairline/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span>ผ่าน ({approvedCount})</span>
                    </span>
                    {missingCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span>ยังไม่ส่ง ({missingCount})</span>
                      </span>
                    )}
                    {revisionCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span>แก้ไข ({revisionCount})</span>
                      </span>
                    )}
                    {waitingCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-sky-500" />
                        <span>รอตรวจ ({waitingCount})</span>
                      </span>
                    )}
                    {lockedCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-slate-300" />
                        <span>ยังไม่เปิด</span>
                      </span>
                    )}
                  </div>

                  {isNotOnCurrentWeek && currentActiveSchedule && (
                    <button
                      type="button"
                      tabIndex={isExpanded ? 0 : -1}
                      onClick={() =>
                        handleSelectWeek(currentActiveSchedule.weekNumber)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-primary transition active:scale-[0.97] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>
                        กลับสัปดาห์ที่ {currentActiveSchedule.weekNumber}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Cross-fades smoothly on week change; Priority-ordered on Mobile when Revision Needed */}
      <div
        key={selectedWeek}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-crossfade"
      >
        <div
          className={`lg:col-span-7 ${
            needsRevision ? "order-2 lg:order-1" : "order-1"
          }`}
        >
          <SubmissionBox
            taskId={taskId}
            groupId={groupId}
            weekNumber={selectedWeek}
            taskTitle="ส่งไฟล์เอกสาร"
            isUnlocked={isUnlocked}
            lockReason={lockReason}
            currentSubmission={currentSubmission}
            userRole={userRole}
            pdfOnly={true}
            lateBannerText={selectedLateBannerText}
            signedBackupUrl={currentSubmission?.signedBackupUrl || null}
            requiresSignedConfirm={Boolean(
              currentSubmission?.status === "CHANGES_REQUESTED_TIER2" &&
                currentSubmission?.signedBackupUrl
            )}
            isMarkedLate={Boolean(currentSubmission?.isLate)}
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
            emptyLabel="ยังไม่มีคำสั่งแก้ไขหรือข้อเสนอแนะในสัปดาห์นี้"
          />
        </div>
      </div>
    </div>
  );
}
