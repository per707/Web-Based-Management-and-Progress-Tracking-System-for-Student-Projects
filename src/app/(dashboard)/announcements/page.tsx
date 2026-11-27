import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { createAnnouncementAction, deleteAnnouncementAction } from "@/actions/announcementActions";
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
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
              กระดานประกาศรายวิชา
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            ประกาศข่าวสารและข้อความประชาสัมพันธ์
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {user.role === "STUDENT" && studentGroupTrackLabel
              ? `แสดงเฉพาะประกาศของสาขาที่สังกัด (${studentGroupTrackLabel})`
              : isInstructor && instructorTrackLabel
              ? `จัดการและแสดงประกาศเฉพาะสาขาในความรับผิดชอบ (${instructorTrackLabel})`
              : "ติดตามข่าวสารทั่วไปของรายวิชาแยกตามสาขา (แยกส่วนจากระบบจัดการนัดสอบโครงงาน)"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* If Instructor: Post Announcement Form (4 cols) */}
        {isInstructor && (
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-blue-600" />
              <span>สร้างประกาศใหม่</span>
            </h3>

            <form
              action={async (fd) => {
                "use server";
                await createAnnouncementAction(fd);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">หัวข้อประกาศ *</label>
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="เช่น กำหนดการส่งงาน หรือ แจ้งการไม่อยู่..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-shadow"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">เนื้อหาประกาศ *</label>
                <textarea
                  name="content"
                  required
                  rows={4}
                  placeholder="รายละเอียดข้อความที่ต้องการแจ้งให้นักศึกษาและอาจารย์ทราบ..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-shadow"
                />
              </div>

              <div className="flex items-center gap-2">
                <input type="checkbox" name="isPinned" id="isPinned" className="rounded focus-visible:ring-2 focus-visible:ring-blue-500" />
                <label htmlFor="isPinned" className="font-semibold text-slate-700 cursor-pointer">
                  ปักหมุดไว้บนสุด (Pinned)
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm mt-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 transition-all active:scale-[0.99]"
              >
                โพสต์ประกาศ
              </button>
            </form>
          </div>
        )}

        {/* Announcements List */}
        <div className={isInstructor ? "lg:col-span-8 space-y-4" : "lg:col-span-12 space-y-4"}>
          {announcements.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-2xs">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto shadow-2xs">
                <Megaphone className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-slate-800">ยังไม่มีประกาศข่าวสารในขณะนี้</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                อาจารย์ประจำวิชาจะโพสต์แจ้งกำหนดการ นัดหมาย และข่าวสารสำคัญของวิชาโครงงานที่นี่
              </p>
            </div>
          ) : (
            announcements.map((a) => (
              <div
                key={a.id}
                className={`bg-white border rounded-2xl p-6 shadow-sm transition relative ${
                  a.isPinned ? "border-blue-300 ring-1 ring-blue-100" : "border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.isPinned && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 flex items-center gap-1">
                        <Pin className="w-3 h-3" /> ปักหมุด
                      </span>
                    )}
                    {a.author?.instructedTracks?.map((t: any) => (
                      <span
                        key={t.code}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        {getProgramLevelLabel(t.level)} • {t.majorName}
                      </span>
                    ))}
                    <h3 className="text-base font-bold text-slate-800">{a.title}</h3>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {new Date(a.createdAt).toLocaleString("th-TH", { dateStyle: "medium" })}
                    </span>
                    {(a.author?.id === user.id || isAdmin) && (
                      <form
                        action={async () => {
                          "use server";
                          await deleteAnnouncementAction(a.id);
                        }}
                      >
                        <button
                          type="submit"
                          title="ลบประกาศ"
                          aria-label="ลบประกาศนี้"
                          className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed mt-2">
                  {a.content}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>ผู้ประกาศ: <strong className="font-semibold text-slate-700">{a.author?.name || "อาจารย์ประจำวิชา"}</strong> (อาจารย์ประจำวิชา)</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

