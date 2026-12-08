import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { createAnnouncementAction, deleteAnnouncementAction } from "@/actions/announcementActions";
import { ExpandableText } from "@/components/ExpandableText";
import { ServerActionForm } from "@/components/ServerActionForm";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/textLimits";
import { Megaphone, Pin, Trash2, Clock } from "lucide-react";

export default async function AnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const isInstructor = user.role === "INSTRUCTOR";
  const isAdmin = isSuperAdmin(user);

  // Scope announcements:
  // - STUDENT: only see announcements from the instructor of their group's track (or their own majorCode if not in a group yet)
  // - INSTRUCTOR: only see announcements posted by themselves (their own track/major)
  // - ADVISOR / ADMIN: see all announcements with track badges
  const studentTrackCode =
    user.groupMemberships?.[0]?.group?.track?.code || user.majorCode || null;
  const studentGroupTrackLabel = user.groupMemberships?.[0]?.group?.track
    ? `${getProgramLevelLabel(user.groupMemberships[0].group.track.level)} • ${
        user.groupMemberships[0].group.track.majorName
      }`
    : null;

  const whereClause =
    user.role === "STUDENT" && studentTrackCode
      ? {
          author: {
            instructedTracks: {
              some: {
                code: studentTrackCode,
                term: { isActive: true },
              },
            },
          },
        }
      : isInstructor && !isAdmin
      ? {
          authorId: user.id,
        }
      : undefined;

  const announcements = await prisma.announcement.findMany({
    where: whereClause,
    include: {
      author: {
        select: {
          id: true,
          name: true,
          instructedTracks: {
            where: { term: { isActive: true } },
            select: { code: true, level: true, majorName: true },
          },
        },
      },
    },
    orderBy: [
      { isPinned: "desc" },
      { createdAt: "desc" },
    ],
    take: 30,
  });

  const instructorTrackLabel =
    user.instructedTracks?.length > 0
      ? user.instructedTracks
          .map((t: any) => `${getProgramLevelLabel(t.level)} • ${t.majorName}`)
          .join(", ")
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              กระดานประกาศรายวิชา
            </span>
          </div>
          <h2 className="text-2xl font-bold text-ink tracking-tight mt-0.5">
            ประกาศข่าวสารและข้อความประชาสัมพันธ์
          </h2>
          <p className="text-xs text-ink-muted mt-1">
            {user.role === "STUDENT" && studentGroupTrackLabel
              ? `แสดงเฉพาะประกาศของสาขาที่สังกัด (${studentGroupTrackLabel})`
              : isInstructor && instructorTrackLabel
              ? `จัดการและแสดงประกาศเฉพาะสาขาในความรับผิดชอบ (${instructorTrackLabel})`
              : "ติดตามข่าวสารทั่วไปของรายวิชาแยกตามสาขา"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* If Instructor: Post Announcement Form (4 cols) */}
        {isInstructor && (
          <div className="lg:col-span-4 bg-surface border border-hairline rounded-3xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h3 className="text-sm font-bold text-ink mb-3 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-primary" />
              <span>สร้างประกาศใหม่</span>
            </h3>

            <ServerActionForm
              action={createAnnouncementAction}
              successMessage="เผยแพร่ประกาศเรียบร้อยแล้ว"
              resetOnSuccess
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-ink-secondary mb-1">
                  หัวข้อประกาศ * (สูงสุด {MAX_TITLE_LENGTH} ตัวอักษร)
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  placeholder="เช่น กำหนดการส่งงาน หรือ แจ้งการไม่อยู่..."
                  className="w-full p-2.5 rounded-xl border border-hairline bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-shadow"
                />
              </div>

              <div>
                <label className="block font-bold text-ink-secondary mb-1">
                  เนื้อหาประกาศ * (สูงสุด {MAX_DESCRIPTION_LENGTH.toLocaleString("th-TH")} ตัวอักษร)
                </label>
                <textarea
                  name="content"
                  required
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  rows={4}
                  placeholder="รายละเอียดข้อความที่ต้องการแจ้งให้นักศึกษาและอาจารย์ทราบ..."
                  className="w-full p-2.5 rounded-xl border border-hairline bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-shadow"
                />
              </div>

              <div className="flex items-center gap-2">
                <input type="checkbox" name="isPinned" id="isPinned" className="rounded focus-visible:ring-2 focus-visible:ring-primary" />
                <label htmlFor="isPinned" className="font-semibold text-ink-secondary cursor-pointer">
                  ปักหมุดไว้บนสุด
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-full font-bold text-white bg-primary hover:bg-primary-hover shadow-sm mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-all active:scale-[0.99]"
              >
                โพสต์ประกาศ
              </button>
            </ServerActionForm>
          </div>
        )}

        {/* Announcements List */}
        <div className={isInstructor ? "lg:col-span-8 space-y-4" : "lg:col-span-12 space-y-4"}>
          {announcements.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-3xl p-12 text-center space-y-3 shadow-2xs">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 text-primary flex items-center justify-center mx-auto shadow-2xs">
                <Megaphone className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-ink">ยังไม่มีประกาศข่าวสารในขณะนี้</h4>
              <p className="text-xs text-ink-muted max-w-sm mx-auto leading-relaxed">
                อาจารย์ประจำวิชาจะโพสต์แจ้งกำหนดการ นัดหมาย และข่าวสารสำคัญของวิชาโครงงานที่นี่
              </p>
            </div>
          ) : (
            announcements.map((a) => (
              <div
                key={a.id}
                className={`bg-surface border rounded-3xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition relative ${
                  a.isPinned ? "border-emerald-300 ring-1 ring-emerald-100" : "border-hairline"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {a.isPinned && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                        <Pin className="w-3 h-3" /> ปักหมุด
                      </span>
                    )}
                    {a.author?.instructedTracks?.map((t: any) => (
                      <span
                        key={t.code}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-canvas text-ink-secondary border border-hairline"
                      >
                        {getProgramLevelLabel(t.level)} • {t.majorName}
                      </span>
                    ))}
                    <h3 className="text-base font-bold text-ink break-words">{a.title}</h3>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-ink-muted shrink-0">
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-ink-muted" />
                      {new Date(a.createdAt).toLocaleString("th-TH", { dateStyle: "medium" })}
                    </span>
                    {(a.author?.id === user.id || isAdmin) && (
                      <ServerActionForm
                        action={deleteAnnouncementAction}
                        confirmTitle="ยืนยันการลบประกาศ"
                        confirmMessage={`ต้องการลบประกาศ "${a.title}" ใช่หรือไม่?`}
                        confirmVariant="danger"
                        className="inline"
                      >
                        <input type="hidden" name="announcementId" value={a.id} />
                        <button
                          type="submit"
                          title="ลบประกาศ"
                          aria-label="ลบประกาศนี้"
                          className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-rose-50 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </ServerActionForm>
                    )}
                  </div>
                </div>

                <div className="mt-2">
                  <ExpandableText
                    text={a.content}
                    modalTitle={a.title}
                    previewChars={260}
                    maxLines={4}
                    className="text-xs sm:text-sm text-ink-secondary leading-relaxed"
                  />
                </div>

                <div className="mt-4 pt-3 border-t border-hairline flex items-center justify-between text-xs text-ink-muted">
                  <span>ผู้ประกาศ: <strong className="font-semibold text-ink-secondary">{a.author?.name || "อาจารย์ประจำวิชา"}</strong> (อาจารย์ประจำวิชา)</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

