import { getCurrentUser } from "@/lib/auth";
import { getActiveTermWithTracks } from "@/lib/academic";
import { getProgramLevelLabel, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { updateTrackScheduleAction, extendWeekDeadlineAction } from "@/actions/scheduleActions";
import { ServerActionForm } from "@/components/ServerActionForm";
import { TrackRegistrationCard } from "@/components/TrackRegistrationCard";
import { Calendar, Clock } from "lucide-react";
import Link from "next/link";

const TH_DATE_FMT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const TH_DATETIME_FMT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const BANGKOK_ISO_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export default async function ScheduleManagementPage({
  searchParams,
}: {
  searchParams?: Promise<{ trackId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "INSTRUCTOR" && !isSuperAdmin(user))) {
    return <div className="p-8 text-center text-slate-500">เฉพาะอาจารย์ประจำวิชาหรือผู้ดูแลระบบเท่านั้น</div>;
  }

  const activeTerm = await getActiveTermWithTracks();
  const allTracks = activeTerm?.tracks ?? [];
  const canViewAllTracks = isSuperAdmin(user);

  const visibleTracks = canViewAllTracks
    ? allTracks
    : allTracks.filter((t) => t.instructorId === user.id);

  if (visibleTracks.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 bg-white border border-slate-200 rounded-2xl">
        ยังไม่มีรุ่น/สาขาวิชาที่ผูกไว้กับบัญชีของท่านในภาคเรียนปัจจุบัน
      </div>
    );
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const selectedTrack =
    visibleTracks.find((t) => t.id === resolvedParams?.trackId) || visibleTracks[0];

  const [schedules, enrolledCount] = await Promise.all([
    prisma.weeklyTk2Schedule.findMany({
      where: { trackId: selectedTrack.id },
      orderBy: { weekNumber: "asc" },
    }),
    prisma.user.count({
      where: { role: "STUDENT", enrolledTrackId: selectedTrack.id },
    }),
  ]);

  const defaultDateStr = selectedTrack.startDate
    ? BANGKOK_ISO_DATE_FMT.format(new Date(selectedTrack.startDate))
    : BANGKOK_ISO_DATE_FMT.format(new Date());

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              การตั้งค่าระบบแยกตามระดับชั้นและสาขางาน
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            ตั้งค่ารอบสัปดาห์ ทค.2 ({selectedTrack.totalWeeks} สัปดาห์)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ภาคเรียน {activeTerm?.semester || 1}/{activeTerm?.academicYear || "2569"} •{" "}
            {getProgramLevelLabel(selectedTrack.level)} {selectedTrack.majorName} (ผู้รับผิดชอบ:{" "}
            {selectedTrack.instructor?.name || "-"})
          </p>
        </div>

        {/* Track selector if user manages/views multiple tracks */}
        {visibleTracks.length > 1 && (
          <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-2xs">
            {visibleTracks.map((t) => {
              const isSelected = t.id === selectedTrack.id;
              return (
                <Link
                  key={t.id}
                  href={`/instructor/schedule?trackId=${t.id}`}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    isSelected
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {getProgramLevelLabel(t.level)} {t.majorName} ({t.totalWeeks} สัป.)
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Track Class Join Code & MOE Curriculum Settings */}
      <TrackRegistrationCard
        key={selectedTrack.id}
        trackId={selectedTrack.id}
        trackLabel={`${getProgramLevelLabel(selectedTrack.level)} ${selectedTrack.majorName}`}
        initialJoinCode={selectedTrack.joinCode || null}
        initialIsOpen={selectedTrack.isRegistrationOpen}
        initialCurriculumCode={selectedTrack.curriculumCode || null}
        initialMajorName={selectedTrack.majorName}
        enrolledCount={enrolledCount}
        isAdmin={isSuperAdmin(user)}
      />

      {/* Track Config Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-emerald-600" />
          <span>
            กำหนดวันเปิดภาคเรียน ({getProgramLevelLabel(selectedTrack.level)}{" "}
            {selectedTrack.majorName})
          </span>
        </h3>

        <ServerActionForm
          key={selectedTrack.id}
          action={updateTrackScheduleAction}
          successMessage="บันทึกวันเปิดภาคเรียนและคำนวณตาราง ทค.2 เรียบร้อยแล้ว"
          className="flex flex-wrap items-end gap-4"
        >
          <input type="hidden" name="trackId" value={selectedTrack.id} />

          {isSuperAdmin(user) && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ปีการศึกษา:</label>
                <input
                  type="text"
                  name="academicYear"
                  defaultValue={activeTerm?.academicYear || "2569"}
                  className="text-xs p-2.5 rounded-xl border border-slate-200 w-24 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ภาคเรียนที่:</label>
                <input
                  type="number"
                  name="semester"
                  defaultValue={activeTerm?.semester || 1}
                  className="text-xs p-2.5 rounded-xl border border-slate-200 w-20 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              วันเริ่มต้นสัปดาห์ที่ 1:
            </label>
            <input
              type="date"
              name="startDate"
              defaultValue={defaultDateStr}
              required
              className="text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors"
          >
            บันทึกและคำนวณ {selectedTrack.totalWeeks} สัปดาห์ใหม่
          </button>
        </ServerActionForm>
      </div>

      {/* Weekly Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600" />
            <span>
              ตารางกำหนดส่งงาน ทค.2 ทั้ง {selectedTrack.totalWeeks} สัปดาห์ (
              {getProgramLevelLabel(selectedTrack.level)} {selectedTrack.majorName})
            </span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-400">
            * เวลาปิดรับค่าเริ่มต้น: ทุกวันอาทิตย์ เวลา 23:59 น.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3">สัปดาห์</th>
                <th className="p-3">สถานะ</th>
                <th className="p-3">วันเริ่มต้น</th>
                <th className="p-3">วันหมดเขต (Deadline)</th>
                <th className="p-3 text-right">ปรับขยายเวลาส่ง</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((s) => {
                const startMs = new Date(s.startDate).getTime();
                const endMs = new Date(s.endDate).getTime();
                const isCurrent = nowMs >= startMs && nowMs <= endMs;
                const isPastWeek = nowMs > endMs;

                return (
                  <tr
                    key={s.id}
                    className={`transition-colors ${
                      isCurrent
                        ? "bg-amber-50/40 hover:bg-amber-50/70"
                        : "hover:bg-slate-50/50"
                    }`}
                  >
                    <td className="p-3 font-bold text-slate-800">
                      สัปดาห์ที่ {s.weekNumber}
                    </td>
                    <td className="p-3">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          สัปดาห์ปัจจุบัน
                        </span>
                      ) : isPastWeek ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                          ผ่านไปแล้ว
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700">
                          สัปดาห์ในอนาคต
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-slate-600">
                      {TH_DATE_FMT.format(new Date(s.startDate))}
                    </td>
                    <td className="p-3 font-medium text-slate-800">
                      {TH_DATETIME_FMT.format(new Date(s.endDate))}
                    </td>
                    <td className="p-3 text-right">
                      <ServerActionForm
                        action={extendWeekDeadlineAction}
                        successMessage="ขยายเวลาส่งงานเรียบร้อยแล้ว"
                        className="inline-flex items-center gap-2"
                      >
                        <input type="hidden" name="trackId" value={selectedTrack.id} />
                        <input type="hidden" name="weekNumber" value={s.weekNumber} />
                        <input
                          type="datetime-local"
                          name="newEndDate"
                          required
                          className="p-1.5 rounded-lg border border-slate-200 text-[11px] bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <button
                          type="submit"
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100 border border-indigo-200 text-[11px] transition-colors"
                        >
                          ขยายเวลา
                        </button>
                      </ServerActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
