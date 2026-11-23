"use client";

import { useState } from "react";
import { SubmissionBox } from "./SubmissionBox";
import { StickyFeedback } from "./StickyFeedback";
import { isWithinInterval, isPast, isFuture } from "date-fns";
import {
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Lock,
  ChevronDown,
  Info,
} from "lucide-react";

interface Tk2ClientViewProps {
  taskId: string;
  groupId: string;
  userRole: string;
  isDefensePassed: boolean;
  totalWeeks?: number;
  trackLabel?: string;
  schedules: any[];
  submissionsByWeek: Record<number, any>;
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
}: Tk2ClientViewProps) {
  const now = new Date();

  // Find the current active week
  const currentActiveSchedule =
    schedules.find((s) => {
      const start = new Date(s.startDate);
      const end = new Date(s.endDate);
      return isWithinInterval(now, { start, end });
    }) || schedules[0];

  const [selectedWeek, setSelectedWeek] = useState<number>(
    currentActiveSchedule?.weekNumber || 1
  );

  const effectiveTotalWeeks = schedules.length > 0 ? schedules.length : totalWeeks;
  const selectedSchedule = schedules.find((s) => s.weekNumber === selectedWeek);
  const currentSubmission = submissionsByWeek[selectedWeek] || null;

  // Calculate completion percentage
  const approvedCount = Object.values(submissionsByWeek).filter(
    (s: any) => s.status === "APPROVED"
  ).length;
  const progressPercent = Math.round((approvedCount / Math.max(1, effectiveTotalWeeks)) * 100);

  // Check week availability
  const isWeekCurrent = selectedSchedule?.weekNumber === currentActiveSchedule?.weekNumber;
  const isWeekPast = selectedSchedule ? isPast(new Date(selectedSchedule.endDate)) : false;
  const isWeekFuture = selectedSchedule ? isFuture(new Date(selectedSchedule.startDate)) : false;

  let isUnlocked = true;
  let lockReason = "";

  if (!isDefensePassed) {
    isUnlocked = false;
    lockReason = "ต้องผ่านการสอบนำเสนอหัวข้อ (Topic Defense) ก่อนจึงจะสามารถส่ง ทค.2 ได้";
  } else if (isWeekFuture) {
    isUnlocked = false;
    lockReason = `ยังไม่ถึงกำหนดเวลาส่งของสัปดาห์ที่ ${selectedWeek} (จะเปิดให้ส่งวันที่ ${new Date(
      selectedSchedule.startDate
    ).toLocaleDateString("th-TH")})`;
  } else if (isWeekPast && !currentSubmission) {
    // If past and never submitted, marked as MISSED / ขาดส่ง
    isUnlocked = false;
    lockReason = `หมดเขตการส่งรายงานของสัปดาห์ที่ ${selectedWeek} แล้ว (สถานะ: ขาดส่ง)`;
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card with Overall Progress */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">
                แบบฟอร์ม ทค.2
              </span>
              {trackLabel && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {trackLabel}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
              รายงานความก้าวหน้ารายสัปดาห์ ({effectiveTotalWeeks} สัปดาห์)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              ส่งได้เฉพาะสัปดาห์ปัจจุบัน และปิดรับเมื่อครบกำหนดเวลา (กระบวนการพิจารณา 2 ลำดับขั้น: ที่ปรึกษา → ประจำวิชา)
            </p>
          </div>

          {/* Progress Indicator */}
          <div className="bg-slate-50 border border-slate-200 px-5 py-3 rounded-2xl text-right">
            <div className="text-xs text-slate-500 font-medium">ความคืบหน้ารวม</div>
            <div className="text-2xl font-black text-indigo-700">
              {progressPercent}%{" "}
              <span className="text-xs font-normal text-slate-500">
                ({approvedCount}/{effectiveTotalWeeks} สัปดาห์)
              </span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mb-6">
          <div
            className="bg-indigo-600 h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Dropdown / Horizontal Tabs Selector [ สัปดาห์ที่ X ▾ ] */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-600">เลือกสัปดาห์:</span>
            <div className="relative">
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(parseInt(e.target.value, 10))}
                aria-label="เลือกสัปดาห์ ทค.2"
                className="appearance-none bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-sm px-4 py-2 pr-9 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                {schedules.map((s) => {
                  const sub = submissionsByWeek[s.weekNumber];
                  const isCur = s.weekNumber === currentActiveSchedule?.weekNumber;
                  const isApp = sub?.status === "APPROVED";
                  return (
                    <option key={s.id} value={s.weekNumber}>
                      สัปดาห์ที่ {s.weekNumber} {isCur ? "(สัปดาห์ปัจจุบัน 🔥)" : ""} {isApp ? "✓ ผ่าน" : ""}
                    </option>
                  );
                })}
              </select>
              <ChevronDown className="w-4 h-4 text-indigo-700 absolute right-3 top-3 pointer-events-none" />
            </div>
          </div>

          {/* Quick Schedule Date details */}
          {selectedSchedule && (
            <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>
                ระยะเวลา: {new Date(selectedSchedule.startDate).toLocaleDateString("th-TH")} -{" "}
                {new Date(selectedSchedule.endDate).toLocaleDateString("th-TH")}
              </span>
              {isWeekCurrent && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                  สัปดาห์ปัจจุบัน
                </span>
              )}
            </div>
          )}
        </div>

        {/* Academic Semester Progress Matrix (18 Weeks Grouped by Phase) */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold text-slate-700">
              ผังการส่งรายงาน {effectiveTotalWeeks} สัปดาห์ (Semester Schedule Grid):
            </span>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> ผ่านแล้ว
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> สัปดาห์นี้
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-slate-300" /> ยังไม่ถึง
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 lg:grid-cols-9 gap-2">
            {schedules.map((s) => {
              const isSelected = s.weekNumber === selectedWeek;
              const isCur = s.weekNumber === currentActiveSchedule?.weekNumber;
              const sub = submissionsByWeek[s.weekNumber];
              const isApp = sub?.status === "APPROVED";
              const isWaiting =
                sub?.status === "SUBMITTED_TIER1" || sub?.status === "SUBMITTED_TIER2";
              const isPastWeek = isPast(new Date(s.endDate));

              let statusStyles = "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100";
              let badgeText = "";

              if (isApp) {
                statusStyles = "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100";
                badgeText = "✓ ผ่าน";
              } else if (isWaiting) {
                statusStyles = "bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100";
                badgeText = "รอตรวจ";
              } else if (isCur) {
                statusStyles = "bg-amber-50 text-amber-900 border-amber-300 ring-2 ring-amber-200";
                badgeText = "🔥 สัปดาห์นี้";
              } else if (isPastWeek && !sub) {
                statusStyles = "bg-rose-50 text-rose-700 border-rose-200";
                badgeText = "ขาดส่ง";
              }

              if (isSelected) {
                statusStyles = "bg-indigo-600 text-white border-indigo-700 ring-2 ring-indigo-300 shadow-sm";
              }

              return (
                <button
                  key={s.id}
                  onClick={() => setSelectedWeek(s.weekNumber)}
                  className={`p-2 rounded-xl text-center border transition-all ${statusStyles}`}
                >
                  <div className="text-[11px] font-bold">สัปดาห์ {s.weekNumber}</div>
                  <div
                    className={`text-[9px] font-semibold mt-0.5 truncate ${
                      isSelected ? "text-indigo-100" : ""
                    }`}
                  >
                    {badgeText || `${new Date(s.startDate).getDate()}/${new Date(s.startDate).getMonth() + 1}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Grid: Submission Box & Sticky Feedback for Selected Week */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <SubmissionBox
            taskId={taskId}
            groupId={groupId}
            weekNumber={selectedWeek}
            taskTitle={`ทค.2 รายงานความก้าวหน้า`}
            isUnlocked={isUnlocked}
            lockReason={lockReason}
            currentSubmission={currentSubmission}
            userRole={userRole}
          />
        </div>

        <div className="lg:col-span-5">
          <StickyFeedback feedbacks={currentSubmission?.feedbacks || []} />
        </div>
      </div>
    </div>
  );
}

