import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createAnnouncementAction, deleteAnnouncementAction } from "@/actions/announcementActions";
import { Megaphone, Pin, PlusCircle, Trash2, Calendar, Clock } from "lucide-react";

export default async function AnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const announcements = await prisma.announcement.findMany({
    include: { author: true },
    orderBy: [
      { isPinned: "desc" },
      { createdAt: "desc" },
    ],
  });

  const isInstructor = user.role === "INSTRUCTOR";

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
            ประกาศข่าวสารและข้อความจากอาจารย์ประจำวิชา
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ติดตามข่าวสาร นัดหมาย หรือการแจ้งลา/ไม่อยู่ห้องพักของอาจารย์ประจำวิชา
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
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">เนื้อหาประกาศ *</label>
                <textarea
                  name="content"
                  required
                  rows={4}
                  placeholder="รายละเอียดข้อความที่ต้องการแจ้งให้นักศึกษาและอาจารย์ทราบ..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <input type="checkbox" name="isPinned" id="isPinned" className="rounded" />
                <label htmlFor="isPinned" className="font-semibold text-slate-700 cursor-pointer">
                  ปักหมุดไว้บนสุด (Pinned)
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm mt-2"
              >
                โพสต์ประกาศ
              </button>
            </form>
          </div>
        )}

        {/* Announcements List */}
        <div className={isInstructor ? "lg:col-span-8 space-y-4" : "lg:col-span-12 space-y-4"}>
          {announcements.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs text-slate-400">
              ยังไม่มีประกาศข่าวสารในขณะนี้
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
                  <div className="flex items-center gap-2">
                    {a.isPinned && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 flex items-center gap-1">
                        <Pin className="w-3 h-3" /> ปักหมุด
                      </span>
                    )}
                    <h3 className="text-base font-bold text-slate-800">{a.title}</h3>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(a.createdAt).toLocaleString("th-TH", { dateStyle: "medium" })}
                    </span>
                    {isInstructor && (
                      <form
                        action={async () => {
                          "use server";
                          await deleteAnnouncementAction(a.id);
                        }}
                      >
                        <button
                          type="submit"
                          title="ลบประกาศ"
                          className="p-1 hover:text-rose-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed mt-2">
                  {a.content}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>ผู้ประกาศ: {a.author.name} (อาจารย์ประจำวิชา)</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

