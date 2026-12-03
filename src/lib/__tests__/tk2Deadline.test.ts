import assert from "node:assert/strict";
import {
  computeTk2WeekTiming,
  getTopicDefensePassedAt,
  resolveBaselineWeek,
  Tk2ScheduleSlot,
} from "../tk2Deadline";

function makeSchedules(weeks = 15): Tk2ScheduleSlot[] {
  const baseStart = new Date("2026-11-02T00:00:00+07:00").getTime();
  const DAY = 24 * 60 * 60 * 1000;
  return Array.from({ length: weeks }, (_, idx) => {
    const startMs = baseStart + idx * 7 * DAY;
    const endMs = startMs + 7 * DAY - 1;
    return {
      weekNumber: idx + 1,
      startDate: new Date(startMs),
      endDate: new Date(endMs),
    };
  });
}

const schedules = makeSchedules(15);

// 1. CONDITIONAL_PASSED is NOT treated as passed yet
assert.equal(
  getTopicDefensePassedAt({
    status: "CONDITIONAL_PASSED",
    examinedAt: schedules[3].startDate,
  }),
  null
);
const conditionalWeek1 = computeTk2WeekTiming({
  weekNumber: 1,
  schedules,
  passedAt: null,
  submission: null,
  nowMs: new Date(schedules[5].startDate).getTime(),
});
assert.equal(conditionalWeek1.showOverdueNotSubmitted, false);
assert.equal(conditionalWeek1.isLateForDisplay, false);

// 2. Passed in Week 4 (Wednesday of Week 4)
const passedInWeek4 = new Date(
  new Date(schedules[3].startDate).getTime() + 2 * 24 * 60 * 60 * 1000
);
assert.equal(resolveBaselineWeek(schedules, passedInWeek4), 4);

// 3. While still inside Week 4: Weeks 1..4 must NOT be marked overdue/late
const midWeek4Now = new Date(schedules[3].endDate).getTime() - 60_000;
for (const wk of [1, 2, 3, 4]) {
  const res = computeTk2WeekTiming({
    weekNumber: wk,
    schedules,
    passedAt: passedInWeek4,
    submission: null,
    nowMs: midWeek4Now,
  });
  assert.equal(res.baselineWeek, 4);
  assert.equal(res.showOverdueNotSubmitted, false, `Week ${wk} should not be late during Week 4`);
  assert.equal(res.isLateForDisplay, false);
}

// 4. After Week 4 ends (into Week 5):
const inWeek5Now = new Date(schedules[4].startDate).getTime() + 60_000;

// 4a. Unsubmitted Week 1..4 becomes overdue
for (const wk of [1, 2, 3, 4]) {
  const res = computeTk2WeekTiming({
    weekNumber: wk,
    schedules,
    passedAt: passedInWeek4,
    submission: null,
    nowMs: inWeek5Now,
  });
  assert.equal(res.showOverdueNotSubmitted, true, `Week ${wk} should be overdue in Week 5`);
  assert.equal(res.isLateForDisplay, true);
}

// 4b. Submitted on time during Week 4, still waiting for teacher review in Week 5 -> NOT late
const waitingReviewTimely = computeTk2WeekTiming({
  weekNumber: 2,
  schedules,
  passedAt: passedInWeek4,
  submission: {
    status: "SUBMITTED_TIER1",
    firstSubmittedAt: new Date(new Date(schedules[3].endDate).getTime() - 10_000),
  },
  nowMs: inWeek5Now,
});
assert.equal(waitingReviewTimely.isSubmittedLate, false);
assert.equal(waitingReviewTimely.isLateForDisplay, false);

// 4c. Submitted late in Week 5 for Week 3 -> marked submitted late
const submittedLateWeek3 = computeTk2WeekTiming({
  weekNumber: 3,
  schedules,
  passedAt: passedInWeek4,
  submission: {
    status: "SUBMITTED_TIER2",
    firstSubmittedAt: new Date(inWeek5Now),
  },
  nowMs: inWeek5Now,
});
assert.equal(submittedLateWeek3.isSubmittedLate, true);
assert.equal(submittedLateWeek3.isLateForDisplay, true);
assert.equal(submittedLateWeek3.lateDays >= 1, true);

// 4d. Week 5 itself during Week 5 -> NOT overdue yet
const week5DuringWeek5 = computeTk2WeekTiming({
  weekNumber: 5,
  schedules,
  passedAt: passedInWeek4,
  submission: null,
  nowMs: inWeek5Now,
});
assert.equal(week5DuringWeek5.showOverdueNotSubmitted, false);

// 5. Week 5+ follow normal per-week deadlines in Week 6
const inWeek6Now = new Date(schedules[5].startDate).getTime() + 60_000;
const week5InWeek6 = computeTk2WeekTiming({
  weekNumber: 5,
  schedules,
  passedAt: passedInWeek4,
  submission: null,
  nowMs: inWeek6Now,
});
assert.equal(week5InWeek6.showOverdueNotSubmitted, true);

// 6. Approved submission respects instructor's explicit isLate flag
const approvedForgiven = computeTk2WeekTiming({
  weekNumber: 3,
  schedules,
  passedAt: passedInWeek4,
  submission: {
    status: "APPROVED",
    firstSubmittedAt: new Date(inWeek5Now),
    isLate: false,
  },
  nowMs: inWeek6Now,
});
assert.equal(approvedForgiven.isLateForDisplay, false);

const approvedMarkedLate = computeTk2WeekTiming({
  weekNumber: 3,
  schedules,
  passedAt: passedInWeek4,
  submission: {
    status: "APPROVED",
    firstSubmittedAt: new Date(inWeek5Now),
    isLate: true,
  },
  nowMs: inWeek6Now,
});
assert.equal(approvedMarkedLate.isLateForDisplay, true);

console.log("All tk2Deadline unit tests passed!");
