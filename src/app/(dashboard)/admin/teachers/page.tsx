import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createTeacherAction, deleteUserAction } from "@/actions/adminUserActions";
import { Users, UserPlus, Trash2, ShieldCheck, GraduationCap } from "lucide-react";

export default async function AdminTeachersPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return <div className="p-8 text-center text-slate-500">เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div>;
  }

  const teachers = await prisma.user.findMany({
    where: {
      role: { in: ["ADVISOR", "INSTRUCTOR"] },
    },
    include: {
      advisedGroups: {
        where: { isLocked: true },
      },
    },
    orderBy: { role: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
          <span className="text-xs font-bold text-rose-700 uppercase tracking-wider">
            ผู้ดูแลระบบ (System Admin)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          จัดการรายชื่ออาจารย์ผู้เชี่ยวชาญ & อาจารย์ประจำวิชา
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          เพิ่ม/แก้ไขข้อมูลอาจารย์ผู้เชี่ยวชาญ (ที่ปรึกษา) และอาจารย์ประจำวิชา
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Teacher Form (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-purple-600" />
            <span>เพิ่มอาจารย์ใหม่</span>
          </h3>

          <form
            action={async (fd) => {
              "use server";
              await createTeacherAction(fd);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 mb-1">บทบาทอาจารย์ *</label>
              <select
                name="role"
                required
                className="w-full p-2.5 rounded-xl border border-slate-200"
              >
                <option value="ADVISOR">อาจารย์ผู้เชี่ยวชาญ (ที่ปรึกษาโครงงาน)</option>
                <option value="INSTRUCTOR">อาจารย์ประจำวิชา (Course Instructor)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">รหัสบัญชี/Username *</label>
              <input
                type="text"
                name="username"
                required
                placeholder="เช่น advisor3 หรือ instructor2"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ชื่อ-นามสกุล (พร้อมคำนำหน้า) *</label>
              <input
                type="text"
                name="name"
                required
                placeholder="เช่น รศ.ดร.สมชาย สมคิด"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ความเชี่ยวชาญ / สาขาที่ชำนาญ</label>
              <input
                type="text"
                name="expertise"
                placeholder="เช่น Web, Cloud, AI, Security"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">รหัสผ่านเริ่มต้น</label>
              <input
                type="password"
                name="password"
                defaultValue="password123"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-white bg-purple-600 hover:bg-purple-700 shadow-sm mt-2"
            >
              บันทึกข้อมูลอาจารย์
            </button>
          </form>
        </div>

        {/* Right: Teachers Table (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-purple-600" />
              <span>รายชื่อคณาจารย์ในระบบ ({teachers.length} ท่าน)</span>
            </div>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">ชื่อ-นามสกุล</th>
                  <th className="p-3">บทบาท</th>
                  <th className="p-3">ความเชี่ยวชาญ</th>
                  <th className="p-3">โครงงานที่ดูแล</th>
                  <th className="p-3 text-right">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50">
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{t.name}</div>
                      <div className="text-[10px] text-slate-400">{t.email}</div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.role === "INSTRUCTOR"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-purple-100 text-purple-800"
                        }`}
                      >
                        {t.role === "INSTRUCTOR" ? "อาจารย์ประจำวิชา" : "อาจารย์ผู้เชี่ยวชาญ"}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600 max-w-xs truncate">
                      {t.expertise || "-"}
                    </td>
                    <td className="p-3 text-slate-700 font-bold">
                      {t.role === "ADVISOR" ? `${t.advisedGroups.length} กลุ่ม` : "ทุกกลุ่ม"}
                    </td>
                    <td className="p-3 text-right">
                      <form
                        action={async () => {
                          "use server";
                          await deleteUserAction(t.id);
                        }}
                        className="inline"
                      >
                        <button
                          type="submit"
                          title="ลบอาจารย์"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
    </div>
  );
}

