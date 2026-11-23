import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  createGeneralExamScheduleAction,
  deleteGeneralExamScheduleAction,
} from "@/actions/announcementActions";
import { ServerActionForm } from "@/components/ServerActionForm";
import Link from "next/link";
import { Calendar, CalendarCheck, MapPin, Clock, Trash2, Users } from "lucide-react";

export default async function ExamSchedulePage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const [examSchedules, scheduledGroupDefenses] = await Promise.all([
    prisma.examSchedule.findMany({
      orderBy: { examDate: "asc" },
    }),
    prisma.topicDefense.findMany({
      where: {
        status: "SCHEDULED",
        scheduledDate: { not: null },
      },
      include: {
        expert: { select: { id: true, name: true } },
        group: {
          include: {
            advisor: { select: { id: true, name: true } },
            track: {
              include: {
                instructor: { select: { id: true, name: true } },
              },
            },
            members: {
              include: { user: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { scheduledDate: "asc" },
    }),
  ]);

  const isInstructor =
    user.role === "INSTRUCTOR" || isSuperAdmin(user) || isDepartmentHeadUser(user);

  const getExamTypeBadge = (examType: string) => {
    switch (examType) {
      case "TOPIC_DEFENSE":
        return {
          label: "สอบนำเสนอหัวข้อ",
          className: "bg-status-warning-bg text-status-warning-fg",
        };
      case "FINAL_DEFENSE":
        return {
          label: "สอบนำเสนอโครงการ (Final)",
          className: "bg-status-success-bg text-status-success-fg",
        };
      default:
        return {
          label: "นัดหมายทั่วไป",
          className: "bg-status-info-bg text-status-info-fg",
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-primary-on-container text-xs font-semibold">
          <Calendar className="w-3.5 h-3.5" strokeWidth={2} />
          <span>กำหนดการสอบภาพรวมรายวิชา</span>
        </div>
        <h2 className="text-2xl font-bold text-ink tracking-tight">
          นัดหมายและกำหนดการสอบภาพรวม
        </h2>
        <p className="text-sm text-ink-secondary leading-relaxed">
          ปฏิทินนัดหมายการสอบกลางของรายวิชา (สำหรับการนัดสอบรายกลุ่มและการเชิญกรรมการผู้เชี่ยวชาญ โปรดใช้เมนู{" "}
          <Link
            href="/defense"
            className="text-primary font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            การสอบนำเสนอหัวข้อ
          </Link>
          )
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Instructor: Add Exam Schedule Form */}
        {isInstructor && (
          <div className="lg:col-span-4 bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h3 className="text-base font-semibold text-ink mb-4 flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-primary-container text-primary-on-container flex items-center justify-center shrink-0">
                <CalendarCheck className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </span>
              <span>เพิ่มกำหนดการสอบใหม่</span>
            </h3>

            <ServerActionForm
              action={createGeneralExamScheduleAction}
              successMessage="บันทึกกำหนดการสอบเรียบร้อยแล้ว"
              resetOnSuccess
              className="space-y-3.5 text-sm"
            >
              <div>
                <label htmlFor="exam-title" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  หัวข้อการสอบ *
                </label>
                <input
                  id="exam-title"
                  type="text"
                  name="title"
                  required
                  placeholder="เช่น การสอบนำเสนอหัวข้อโครงการ รอบที่ 1"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
              </div>

              <div>
                <label htmlFor="exam-type" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  ประเภทการสอบ *
                </label>
                <select
                  id="exam-type"
                  name="examType"
                  aria-label="ประเภทการสอบ"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                >
                  <option value="TOPIC_DEFENSE">การสอบนำเสนอหัวข้อ (Topic Defense)</option>
                  <option value="FINAL_DEFENSE">การสอบนำเสนอโครงการฉบับสมบูรณ์ (Final Defense)</option>
                  <option value="OTHER">การนัดหมายอื่นๆ</option>
                </select>
              </div>

              <div>
                <label htmlFor="exam-date" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  วันและเวลาสอบ *
                </label>
                <input
                  id="exam-date"
                  type="datetime-local"
                  name="examDate"
                  required
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
              </div>

              <div>
                <label htmlFor="exam-location" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  สถานที่ / ห้องสอบ *
                </label>
                <input
                  id="exam-location"
                  type="text"
                  name="location"
                  required
                  placeholder="เช่น ห้องบรรยาย 401 อาคารเทคโนโลยี"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-2xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
              </div>

              <div>
                <label htmlFor="exam-description" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  คำชี้แจงเพิ่มเติม
                </label>
                <textarea
                  id="exam-description"
                  name="description"
                  rows={2}
                  placeholder="เช่น เอกสารที่ต้องเตรียมมา, เกณฑ์การแต่งกาย..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-full font-semibold text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.99] shadow-sm transition mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                บันทึกกำหนดการสอบ
              </button>
            </ServerActionForm>
          </div>
        )}

        {/* Schedules Timeline + Confirmed Group Defenses */}
        <div className={isInstructor ? "lg:col-span-8 space-y-5" : "lg:col-span-12 space-y-5"}>
          {/* General Schedules List */}
          {examSchedules.length === 0 ? (
            <div className="bg-canvas/70 border border-dashed border-hairline rounded-3xl p-10 text-center space-y-2">
              <Calendar className="w-9 h-9 text-ink-muted/50 mx-auto" strokeWidth={1.5} />
              <p className="text-sm font-medium text-ink-secondary">
                ยังไม่มีการประกาศกำหนดการสอบกลางในขณะนี้
              </p>
              <p className="text-xs text-ink-muted">
                กำหนดการนัดหมายสอบภาพรวมจะแสดงที่นี่เมื่ออาจารย์ประจำวิชาประกาศ
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {examSchedules.map((es) => {
                const badge = getExamTypeBadge(es.examType);
                return (
                  <div
                    key={es.id}
                    className="bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-md transition-shadow flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <span
                        className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>

                      <h3 className="text-base sm:text-lg font-semibold text-ink leading-snug">
                        {es.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-secondary">
                        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                          <Clock className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} />
                          วันเวลา: {new Date(es.examDate).toLocaleString("th-TH")}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-rose-500 shrink-0" strokeWidth={1.75} />
                          สถานที่: {es.location}
                        </span>
                      </div>

                      {es.description && (
                        <p className="text-xs text-ink-secondary bg-canvas/80 px-3.5 py-2.5 rounded-2xl leading-relaxed">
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
                        className="shrink-0"
                      >
                        <button
                          type="submit"
                          title="ลบกำหนดการ"
                          aria-label="ลบกำหนดการ"
                          className="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:text-status-danger-fg hover:bg-status-danger-bg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Official Scheduled Group Topic Defenses Section */}
          <div className="bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex items-start sm:items-center justify-between gap-3 pb-3.5 border-b border-hairline">
              <div className="flex items-start sm:items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-status-info-bg text-status-info-fg flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-ink leading-snug">
                    ตารางนัดสอบนำเสนอหัวข้อรายกลุ่มที่ยืนยันแล้ว
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    แสดงวันเวลา ห้องสอบ และคณะกรรมการ 3 ท่าน (อาจารย์ประจำวิชา • ที่ปรึกษา • ผู้เชี่ยวชาญ)
                  </p>
                </div>
              </div>

              <span className="px-3 py-1 rounded-full bg-canvas text-xs font-semibold text-ink-secondary shrink-0">
                {scheduledGroupDefenses.length} กลุ่ม
              </span>
            </div>

            {scheduledGroupDefenses.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <CalendarCheck className="w-8 h-8 text-ink-muted/40 mx-auto" strokeWidth={1.5} />
                <p className="text-sm font-medium text-ink-secondary">
                  ยังไม่มีกลุ่มที่ยืนยันตารางสอบนำเสนอหัวข้อในขณะนี้
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {scheduledGroupDefenses.map((def) => {
                  const g = def.group;
                  const isInvolved =
                    g.advisorId === user.id ||
                    def.expertId === user.id ||
                    g.track?.instructorId === user.id ||
                    g.members.some((m) => m.userId === user.id);

                  return (
                    <div
                      key={def.id}
                      className={`p-4 sm:p-5 rounded-2xl border text-xs space-y-2.5 transition ${
                        isInvolved
                          ? "bg-primary-container/45 border-primary/25"
                          : "bg-canvas/70 border-hairline/80"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold px-2.5 py-0.5 rounded-lg bg-surface border border-hairline text-ink">
                            {g.projectCode || "PRJ"}
                          </span>
                          {g.track && (
                            <span className="font-semibold px-2.5 py-0.5 rounded-full bg-status-info-bg text-status-info-fg text-[11px]">
                              {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                            </span>
                          )}
                          {isInvolved && (
                            <span className="font-semibold px-2.5 py-0.5 rounded-full bg-primary text-white text-[11px]">
                              ★ เกี่ยวข้องกับคุณ
                            </span>
                          )}
                        </div>

                        <span className="inline-flex items-center gap-1.5 font-semibold text-primary text-xs">
                          <CalendarCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          {def.scheduledDate
                            ? new Date(def.scheduledDate).toLocaleString("th-TH", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
                            : "-"}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-ink leading-snug">
                        {g.titleTh}
                      </h4>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs text-ink-secondary pt-2.5 border-t border-hairline/70">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" strokeWidth={1.75} />
                          <span>
                            <strong className="font-semibold text-ink">สถานที่:</strong>{" "}
                            {def.room || "ห้องสอบโครงงาน"}
                          </span>
                        </span>
                        <span>
                          <strong className="font-semibold text-ink">กรรมการ 3 ท่าน:</strong>{" "}
                          ประจำวิชา ({g.track?.instructor?.name || "-"}) • ที่ปรึกษา (
                          {g.advisor?.name || "-"}) • ผู้เชี่ยวชาญ ({def.expert?.name || "ตามประกาศ"})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
