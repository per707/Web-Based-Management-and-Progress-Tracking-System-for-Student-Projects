export interface Tk2ScheduleSlot {
  weekNumber: number;
  startDate: Date | string;
  endDate: Date | string;
}

export interface TopicDefenseGateLike {
  status?: string | null;
  conditionApprovedAt?: Date | string | null;
  examinedAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface Tk2SubmissionTimingInput {
  status?: string | null;
  firstSubmittedAt?: Date | string | null;
  submittedAt?: Date | string | null;
  isLate?: boolean | null;
}

export interface Tk2WeekTimingResult {
  baselineWeek: number;
  effectiveDeadlineMs: number | null;
  isPastDeadline: boolean;
  isSubmittedLate: boolean;
  lateDays: number;
  showOverdueNotSubmitted: boolean;
  isLateForDisplay: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toMs(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  const ms = new Date(d).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Returns the timestamp when the group fully passed Topic Defense (TK1 + exam).
 * Groups in CONDITIONAL_PASSED are NOT considered passed yet.
 */
export function getTopicDefensePassedAt(
  topicDefense?: TopicDefenseGateLike | null
): Date | null {
  if (!topicDefense || topicDefense.status !== "PASSED") {
    return null;
  }
  const raw =
    topicDefense.conditionApprovedAt ??
    topicDefense.examinedAt ??
    topicDefense.updatedAt ??
    null;
  if (!raw) return null;
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Finds the baseline week P in which the group passed Topic Defense.
 */
export function resolveBaselineWeek(
  schedules: Tk2ScheduleSlot[],
  passedAt: Date | string | null | undefined
): number {
  if (schedules.length === 0) return 1;
  const sorted = [...schedules].sort((a, b) => a.weekNumber - b.weekNumber);
  const passedMs = toMs(passedAt);
  if (passedMs === null) {
    return sorted[0].weekNumber;
  }

  for (const s of sorted) {
    const startMs = toMs(s.startDate);
    const endMs = toMs(s.endDate);
    if (startMs !== null && endMs !== null && passedMs >= startMs && passedMs <= endMs) {
      return s.weekNumber;
    }
  }

  const firstStart = toMs(sorted[0].startDate);
  if (firstStart !== null && passedMs < firstStart) {
    return sorted[0].weekNumber;
  }

  const last = sorted[sorted.length - 1];
  const lastEnd = toMs(last.endDate);
  if (lastEnd !== null && passedMs > lastEnd) {
    return last.weekNumber;
  }

  // Fallback for gaps between weekly intervals: pick latest week that already started
  let fallback = sorted[0].weekNumber;
  for (const s of sorted) {
    const startMs = toMs(s.startDate);
    if (startMs !== null && startMs <= passedMs) {
      fallback = s.weekNumber;
    }
  }
  return fallback;
}

/**
 * Computes effective deadline and late-submission indicators for a single TK2 week.
 * - Weeks 1..P (where P = week group passed Topic Defense) share week P's endDate as effective deadline.
 * - Weeks P+1..N use their own week's endDate.
 * - Groups that have not passed Topic Defense yet never show overdue/late status.
 */
export function computeTk2WeekTiming(params: {
  weekNumber: number;
  schedules: Tk2ScheduleSlot[];
  passedAt?: Date | string | null;
  submission?: Tk2SubmissionTimingInput | null;
  nowMs?: number;
}): Tk2WeekTimingResult {
  const { weekNumber, schedules, passedAt, submission, nowMs = Date.now() } = params;
  const sorted = [...schedules].sort((a, b) => a.weekNumber - b.weekNumber);
  const baselineWeek = resolveBaselineWeek(sorted, passedAt);
  const targetSchedule = sorted.find((s) => s.weekNumber === weekNumber);
  const baselineSchedule = sorted.find((s) => s.weekNumber === baselineWeek);

  const passedMs = toMs(passedAt);
  const deadlineSource =
    passedMs !== null && weekNumber <= baselineWeek
      ? baselineSchedule ?? targetSchedule
      : targetSchedule;
  const effectiveDeadlineMs = toMs(deadlineSource?.endDate ?? null);

  if (passedMs === null || effectiveDeadlineMs === null) {
    return {
      baselineWeek,
      effectiveDeadlineMs,
      isPastDeadline: false,
      isSubmittedLate: false,
      lateDays: 0,
      showOverdueNotSubmitted: false,
      isLateForDisplay: false,
    };
  }

  const isPastDeadline = nowMs > effectiveDeadlineMs;
  const firstSubmittedMs =
    toMs(submission?.firstSubmittedAt) ?? toMs(submission?.submittedAt);
  const isSubmittedLate = Boolean(
    firstSubmittedMs !== null && firstSubmittedMs > effectiveDeadlineMs
  );

  const lateDays = isSubmittedLate && firstSubmittedMs !== null
    ? Math.max(1, Math.ceil((firstSubmittedMs - effectiveDeadlineMs) / DAY_MS))
    : isPastDeadline
    ? Math.max(1, Math.ceil((nowMs - effectiveDeadlineMs) / DAY_MS))
    : 0;

  const status = submission?.status || "DRAFT";
  const showOverdueNotSubmitted = status === "DRAFT" && isPastDeadline;

  let isLateForDisplay = false;
  if (status === "APPROVED") {
    isLateForDisplay = Boolean(submission?.isLate);
  } else if (
    status === "SUBMITTED_TIER1" ||
    status === "SUBMITTED_TIER2" ||
    status === "CHANGES_REQUESTED_TIER1" ||
    status === "CHANGES_REQUESTED_TIER2"
  ) {
    isLateForDisplay = isSubmittedLate;
  } else {
    isLateForDisplay = showOverdueNotSubmitted;
  }

  return {
    baselineWeek,
    effectiveDeadlineMs,
    isPastDeadline,
    isSubmittedLate,
    lateDays,
    showOverdueNotSubmitted,
    isLateForDisplay,
  };
}
