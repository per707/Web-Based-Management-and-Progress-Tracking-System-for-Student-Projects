import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createGeneralExamScheduleAction,
  deleteGeneralExamScheduleAction,
} from "@/actions/announcementActions";
import { CalendarCheck, MapPin, Clock, PlusCircle, Trash2, ShieldCheck } from "lucide-react";

export default async function ExamSchedulePage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const examSchedules = await prisma.examSchedule.findMany({
    orderBy: { examDate: "asc" },
  });

  const isInstructor = user.role === "INSTRUCTOR";

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
            กำหนดการสอบภาพรวมรายวิชา
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          นัดหมายและกำหนดการสอบโครงงาน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          กำหนดการสอบนำเสนอหัวข้อ, การสอบนำเสนอโครงงานฉบับสมบูรณ์ และการนัดหมายภาพรวมของทุกกลุ่ม
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* If Instructor: Add Exam Schedule Form */}
        {isInstructor && (
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-600" />
              <span>เพิ่มกำหนดการสอบใหม่</span>
            </h3>

            <form
              action={async (fd) => {
                "use server";
                await createGeneralExamScheduleAction(fd);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">หัวข้อการสอบ *</label>
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="เช่น การสอบนำเสนอหัวข้อโครงการ รอบที่ 1"
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">ประเภทการสอบ *</label>
                <select name="examType" className="w-full p-2.5 rounded-xl border border-slate-200">
                  <option value="TOPIC_DEFENSE">การสอบนำเสนอหัวข้อ (Topic Defense)</option>
                  <option value="FINAL_DEFENSE">การสอบนำเสนอโครงการฉบับสมบูรณ์ (Final Defense)</option>
                  <option value="OTHER">การนัดหมายอื่นๆ</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">วันและเวลาสอบ *</label>
                <input
                  type="datetime-local"
                  name="examDate"
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">สถานที่ / ห้องสอบ *</label>
                <input
                  type="text"
                  name="location"
                  required
                  placeholder="เช่น ห้องบรรยาย 401 อาคารเทคโนโลยี"
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">คำชี้แจงเพิ่มเติม</label>
                <textarea
                  name="description"
                  rows={2}
                  placeholder="เช่น เอกสารที่ต้องเตรียมมา, เกณฑ์การแต่งกาย..."
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm mt-2"
              >
                บันทึกกำหนดการสอบ
              </button>
            </form>
          </div>
        )}

        {/* Schedules Timeline */}
        <div className={isInstructor ? "lg:col-span-8 space-y-4" : "lg:col-span-12 space-y-4"}>
          {examSchedules.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-400">
              ยังไม่มีการประกาศกำหนดการสอบในขณะนี้
            </div>
          ) : (
            examSchedules.map((es) => (
              <div
                key={es.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        es.examType === "TOPIC_DEFENSE"
                          ? "bg-amber-100 text-amber-800"
                          : es.examType === "FINAL_DEFENSE"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {es.examType === "TOPIC_DEFENSE"
                        ? "สอบนำเสนอหัวข้อ"
                        : es.examType === "FINAL_DEFENSE"
                        ? "สอบนำเสนอโครงการ (Final)"
                        : "นัดหมายทั่วไป"}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-800">{es.title}</h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      วันเวลา: {new Date(es.examDate).toLocaleString("th-TH")}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" />
                      สถานที่: {es.location}
                    </span>
                  </div>

                  {es.description && (
                    <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {es.description}
                    </p>
                  )}
                </div>

                {isInstructor && (
                  <form
                    action={async () => {
                      "use server";
                      await deleteGeneralExamScheduleAction(es.id);
                    }}
                  >
                    <button
                      type="submit"
                      title="ลบกำหนดการ"
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

