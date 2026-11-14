import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateSemesterStartDateAction, extendWeekDeadlineAction } from "@/actions/scheduleActions";
import { Calendar, Clock, Sliders, CalendarCheck, ShieldCheck } from "lucide-react";

export default async function ScheduleManagementPage() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "INSTRUCTOR" && user.role !== "ADMIN")) {
    return <div className="p-8 text-center text-slate-500">เฉพาะอาจารย์ประจำวิชาเท่านั้น</div>;
  }

  const semesterConfig = await prisma.semesterConfig.findUnique({
    where: { id: "CURRENT" },
  });

  const schedules = await prisma.weeklyTk2Schedule.findMany({
    orderBy: { weekNumber: "asc" },
  });

  const defaultDateStr = semesterConfig?.startDate
    ? new Date(semesterConfig.startDate).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
            การตั้งค่าระบบ (อาจารย์ประจำวิชา)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          ตั้งค่ารอบสัปดาห์ ทค.2 (18 สัปดาห์) & ภาคเรียน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          กำหนดวันเริ่มต้นเปิดภาคเรียนเพียงครั้งเดียว ระบบจะคำนวณ 18 สัปดาห์ให้อัตโนมัติ พร้อมปรับขยายวันส่งรายสัปดาห์ได้
        </p>
      </div>

      {/* Semester Config Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-emerald-600" />
          <span>กำหนดวันเปิดภาคเรียน (Semester Start Date)</span>
        </h3>

        <form
          action={async (formData) => {
            "use server";
            await updateSemesterStartDateAction(formData);
          }}
          className="flex flex-wrap items-end gap-4"
        >
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">ปีการศึกษา:</label>
            <input
              type="text"
              name="academicYear"
              defaultValue={semesterConfig?.academicYear || "2569"}
              className="text-xs p-2.5 rounded-xl border border-slate-200 w-28"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">ภาคเรียนที่:</label>
            <input
              type="number"
              name="semester"
              defaultValue={semesterConfig?.semester || 1}
              className="text-xs p-2.5 rounded-xl border border-slate-200 w-24"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              วันเริ่มต้นสัปดาห์ที่ 1:
            </label>
            <input
              type="date"
              name="startDate"
              defaultValue={defaultDateStr}
              required
              className="text-xs p-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm"
          >
            บันทึกและคำนวณ 18 สัปดาห์ใหม่
          </button>
        </form>
      </div>

      {/* 18 Weeks Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-600" />
          <span>ตารางกำหนดส่งงาน ทค.2 ทั้ง 18 สัปดาห์</span>
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3">สัปดาห์</th>
                <th className="p-3">วันเริ่มต้น</th>
                <th className="p-3">วันหมดเขต (Deadline)</th>
                <th className="p-3 text-right">ปรับขยายเวลาส่ง</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/50">
                  <td className="p-3 font-bold text-slate-800">สัปดาห์ที่ {s.weekNumber}</td>
                  <td className="p-3 text-slate-600">
                    {new Date(s.startDate).toLocaleDateString("th-TH")}
                  </td>
                  <td className="p-3 font-medium text-slate-800">
                    {new Date(s.endDate).toLocaleString("th-TH")}
                  </td>
                  <td className="p-3 text-right">
                    <form
                      action={async (formData) => {
                        "use server";
                        await extendWeekDeadlineAction(formData);
                      }}
                      className="inline-flex items-center gap-2"
                    >
                      <input type="hidden" name="weekNumber" value={s.weekNumber} />
                      <input
                        type="datetime-local"
                        name="newEndDate"
                        required
                        className="p-1.5 rounded-lg border border-slate-200 text-[11px]"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100 border border-indigo-200 text-[11px]"
                      >
                        ขยายเวลา
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
