"use client";

import { useEffect, useRef, useState } from "react";
import { SubmissionBox } from "./SubmissionBox";
import { StickyFeedback } from "./StickyFeedback";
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
  totalWeeks?: number;
  trackLabel?: string;
  schedules: any[];
  submissionsByWeek: Record<number, any>;
  serverNowMs?: number;
}

type WeekStatusKind = "approved" | "waiting" | "pending" | "locked";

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
}): WeekVisual {
  const { submission, isCurrent, isFutureWeek } = params;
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
      label: "ผ่านแล้ว",
    };
  }

  if (st === "SUBMITTED_TIER1" || st === "SUBMITTED_TIER2") {
    return {
      kind: "waiting",
      isRevision: false,
      ringColor: "#3b82f6",
      circleIdleClass:
        "bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100",
      circleSelectedClass:
        "bg-blue-600 text-white border-blue-600 ring-4 ring-blue-500/20 shadow-xs",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      label: "รอตรวจ",
    };
  }

  if (isFutureWeek) {
    return {
      kind: "locked",
      isRevision: false,
      ringColor: "#e2e8f0",
      circleIdleClass:
        "bg-slate-50 text-slate-400 border-slate-200/80 opacity-65 hover:opacity-90",
      circleSelectedClass:
        "bg-slate-600 text-white border-slate-600 ring-4 ring-slate-400/20 opacity-100 shadow-xs",
      badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
      label: "ยังไม่เปิด",
    };
  }

  const isRevision =
    st === "CHANGES_REQUESTED_TIER1" || st === "CHANGES_REQUESTED_TIER2";

  return {
    kind: "pending",
    isRevision,
    ringColor: "#f43f5e",
    circleIdleClass:
      "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100",
    circleSelectedClass:
      "bg-rose-600 text-white border-rose-600 ring-4 ring-rose-500/20 shadow-xs",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    label: isRevision
      ? "ต้องแก้ไข"
      : isCurrent
      ? "สัปดาห์นี้ · ยังไม่ส่ง"
      : "ยังไม่ส่ง",
  };
}

export function Tk2ClientView({
  taskId,
  groupId,
  userRole,
  isDefensePassed,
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
    return {
      schedule: s,
      isCur,
      visual: getWeekStatusVisual({
        submission: sub,
        isCurrent: isCur,
        isFutureWeek,
      }),
    };
  });

  const approvedCount = weekVisuals.filter(
    (w) => w.visual.kind === "approved"
  ).length;
  const waitingCount = weekVisuals.filter(
    (w) => w.visual.kind === "waiting"
  ).length;
  const pendingOpenCount = weekVisuals.filter(
    (w) => w.visual.kind === "pending"
  ).length;
  const revisionCount = weekVisuals.filter(
    (w) => w.visual.isRevision
  ).length;

  const isWeekCurrent =
    selectedSchedule?.weekNumber === currentActiveSchedule?.weekNumber;
  const isWeekFuture = selectedSchedule
    ? nowMs < toMs(selectedSchedule.startDate)
    : false;
  const isNotOnCurrentWeek =
    Boolean(currentActiveSchedule) &&
    selectedWeek !== currentActiveSchedule?.weekNumber;

  const selectedVisual = getWeekStatusVisual({
    submission: currentSubmission,
    isCurrent: isWeekCurrent,
    isFutureWeek: isWeekFuture,
  });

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
      {/* Compact Page Title Header */}
      <div className="px-0.5">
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

      {/* Morphing Dynamic Pill + Segmented Status Ring (Desktop & Mobile)
          Fixed anchor height prevents layout shift when pill expands. */}
      <div className="sticky top-3 z-30 h-[66px] flex justify-center items-start pointer-events-none">
        <div
          ref={pillRef}
          className={`pointer-events-auto relative bg-surface/95 backdrop-blur-md border border-hairline transition-[width,box-shadow,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isExpanded
              ? "w-[min(94vw,430px)] sm:w-[min(94vw,460px)] rounded-[28px] shadow-[0_22px_48px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5"
              : "w-[min(94vw,375px)] rounded-[32px] shadow-[0_8px_24px_-10px_rgba(15,23,42,0.14)] hover:border-slate-300"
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
                  } gap-2 sm:gap-2.5 justify-items-center py-1`}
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
                            className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5"
                            title="สัปดาห์ปัจจุบัน"
                          >
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500 ring-2 ring-surface" />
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
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      <span>ยังไม่ส่ง/แก้ไข ({pendingOpenCount})</span>
                    </span>
                    {waitingCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span>รอตรวจ ({waitingCount})</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-slate-300" />
                      <span>ยังไม่เปิด</span>
                    </span>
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
          />
        </div>

        <div
          className={`lg:col-span-5 lg:sticky lg:top-24 ${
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
