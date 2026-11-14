import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createStudentAction, deleteUserAction } from "@/actions/adminUserActions";
import { Users, UserPlus, Trash2, ArrowLeft, Shield } from "lucide-react";
import Link from "next/link";

export default async function AdminStudentsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return <div className="p-8 text-center text-slate-500">เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div>;
  }

  const students = await prisma.user.findMany({
    where: { role: "STUDENT" },
    include: {
      groupMemberships: {
        where: { status: "ACCEPTED" },
        include: {
          group: true,
        },
      },
    },
    orderBy: { studentCode: "asc" },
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
          จัดการรายชื่อนักศึกษา
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          ผู้ดูแลระบบมีหน้าที่จัดการรายชื่อนักศึกษาและอาจารย์ (ไม่มีสิทธิ์ตรวจหรือจัดการชิ้นงานโครงงาน)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Student Form (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            <span>เพิ่มนักศึกษาใหม่</span>
          </h3>

          <form
            action={async (fd) => {
              "use server";
              await createStudentAction(fd);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 mb-1">รหัสนักศึกษา *</label>
              <input
                type="text"
                name="studentCode"
                required
                placeholder="เช่น 65010006"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">ชื่อ-นามสกุล *</label>
              <input
                type="text"
                name="name"
                required
                placeholder="เช่น นายกิตติศักดิ์ พูลผล"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">สาขาวิชา/ภาควิชา</label>
              <input
                type="text"
                name="department"
                defaultValue="วิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">รหัสผ่านเริ่มต้น</label>
              <input
                type="password"
                name="password"
                defaultValue="123456"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm mt-2"
            >
              บันทึกข้อมูลนักศึกษา
            </button>
          </form>
        </div>

        {/* Right: Students Table (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>รายชื่อนักศึกษาในระบบ ({students.length} คน)</span>
            </div>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">รหัสนักศึกษา</th>
                  <th className="p-3">ชื่อ-นามสกุล</th>
                  <th className="p-3">กลุ่มโครงงาน</th>
                  <th className="p-3 text-right">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((std) => {
                  const group = std.groupMemberships[0]?.group;
                  return (
                    <tr key={std.id} className="hover:bg-slate-50/50">
                      <td className="p-3 font-bold text-indigo-700">{std.studentCode}</td>
                      <td className="p-3 font-semibold text-slate-800">{std.name}</td>
                      <td className="p-3 text-slate-600">
                        {group ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200 text-[10px]">
                            {group.projectCode}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">ยังไม่มีกลุ่ม</span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <form
                          action={async () => {
                            "use server";
                            await deleteUserAction(std.id);
                          }}
                          className="inline"
                        >
                          <button
                            type="submit"
                            title="ลบนักศึกษา"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

