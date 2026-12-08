import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, getMajorLabel, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { createStudentAction, deleteUserAction } from "@/actions/adminUserActions";
import { ServerActionForm } from "@/components/ServerActionForm";
import { Users, UserPlus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";

const PAGE_SIZE = 50;

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user || !isSuperAdmin(user)) {
    return <div className="p-8 text-center text-slate-500">เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div>;
  }

  const sp = (await searchParams) || {};
  const requestedPage = Math.max(1, parseInt(sp.page || "1", 10) || 1);

  const totalStudents = await prisma.user.count({ where: { role: "STUDENT" } });
  const totalPages = Math.max(1, Math.ceil(totalStudents / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const students = await prisma.user.findMany({
    where: { role: "STUDENT" },
    select: {
      id: true,
      username: true,
      name: true,
      studentCode: true,
      programLevel: true,
      majorCode: true,
      groupMemberships: {
        where: { status: "ACCEPTED" },
        select: {
          group: {
            select: { projectCode: true },
          },
        },
      },
    },
    orderBy: [{ programLevel: "asc" }, { majorCode: "asc" }, { studentCode: "asc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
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
          จัดการรายชื่อนักศึกษา (ปวช. 18 สัปดาห์ & ปวส. 15 สัปดาห์ 4 สาขา)
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          กำหนดระดับชั้นและสาขางานของนักศึกษาเพื่อให้ระบบผูกหลักสูตรและอาจารย์ประจำวิชาอัตโนมัติ
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Student Form (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            <span>เพิ่มนักศึกษาใหม่</span>
          </h3>

          <ServerActionForm
            action={createStudentAction}
            successMessage="เพิ่มข้อมูลนักศึกษาเรียบร้อยแล้ว"
            resetOnSuccess
            className="space-y-3 text-xs"
          >
            <div>
              <label htmlFor="std-code" className="block font-bold text-slate-700 mb-1">
                รหัสนักศึกษา 11 หลัก (ใช้เป็น Username) *
              </label>
              <input
                id="std-code"
                type="text"
                name="studentCode"
                required
                maxLength={11}
                placeholder="กรอกรหัสนักศึกษาตัวเลข 11 หลัก"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label htmlFor="std-name" className="block font-bold text-slate-700 mb-1">
                ชื่อ-นามสกุล *
              </label>
              <input
                id="std-name"
                type="text"
                name="name"
                required
                placeholder="เช่น นายกิตติศักดิ์ พูลผล"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label htmlFor="std-level" className="block font-bold text-slate-700 mb-1">
                ระดับชั้น (ระยะเวลาหลักสูตร) *
              </label>
              <select
                id="std-level"
                name="programLevel"
                defaultValue="PVS"
                aria-label="ระดับชั้น"
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                <option value="PVC">ปวช. (18 สัปดาห์)</option>
                <option value="PVS">ปวส. (15 สัปดาห์)</option>
              </select>
            </div>

            <div>
              <label htmlFor="std-major" className="block font-bold text-slate-700 mb-1">
                สาขางาน (สำหรับ ปวส. / ปวช.) *
              </label>
              <select
                id="std-major"
                name="majorCode"
                defaultValue="PVS_PROG"
                aria-label="สาขางาน"
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-medium"
              >
                <option value="PVC_ALL">เทคโนโลยีคอมพิวเตอร์ (ปวช. 18 สัปดาห์)</option>
                <option value="PVS_PROG">ปวส. สาขางานโปรแกรมเมอร์ (15 สัปดาห์)</option>
                <option value="PVS_NET">ปวส. สาขางานเครือข่าย (15 สัปดาห์)</option>
                <option value="PVS_GAME">ปวส. สาขางานเกมและแอนิเมชัน (15 สัปดาห์)</option>
                <option value="PVS_TECH">ปวส. สาขางานเทคโนโลยีคอมพิวเตอร์ (15 สัปดาห์)</option>
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                * หากเลือกระดับ ปวช. ระบบจะจัดเข้าสาขาเทคโนโลยีคอมพิวเตอร์ (ปวช. 18 สัปดาห์) อัตโนมัติ
              </p>
            </div>

            <div>
              <label htmlFor="std-pass" className="block font-bold text-slate-700 mb-1">
                รหัสผ่านเริ่มต้น
              </label>
              <input
                id="std-pass"
                type="password"
                name="password"
                defaultValue="password123"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm mt-2"
            >
              บันทึกข้อมูลนักศึกษา
            </button>
          </ServerActionForm>
        </div>

        {/* Right: Students Table (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>รายชื่อนักศึกษาในระบบ ({totalStudents} คน)</span>
            </div>
            {totalPages > 1 && (
              <span className="text-xs font-medium text-slate-500">
                หน้า {currentPage} / {totalPages}
              </span>
            )}
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">รหัสนักศึกษา / Username</th>
                  <th className="p-3">ชื่อ-นามสกุล</th>
                  <th className="p-3">ระดับชั้น & สาขางาน</th>
                  <th className="p-3">กลุ่มโครงงาน</th>
                  <th className="p-3 text-right">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((std) => {
                  const group = std.groupMemberships[0]?.group;
                  return (
                    <tr key={std.id} className="hover:bg-slate-50/50">
                      <td className="p-3">
                        <div className="font-bold text-indigo-700">{std.studentCode || std.username}</div>
                        <div className="text-[10px] text-slate-400">username: {std.username}</div>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{std.name}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            std.programLevel === "PVC"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          {getProgramLevelLabel(std.programLevel)} • {getMajorLabel(std.majorCode)}
                        </span>
                      </td>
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
                        <ServerActionForm
                          action={deleteUserAction}
                          confirmTitle="ยืนยันการลบนักศึกษา"
                          confirmMessage={`ต้องการลบบัญชีนักศึกษา "${std.name}" (${std.studentCode || std.username}) ใช่หรือไม่?`}
                          confirmVariant="danger"
                          successMessage="ลบข้อมูลนักศึกษาเรียบร้อยแล้ว"
                          className="inline"
                        >
                          <input type="hidden" name="userId" value={std.id} />
                          <button
                            type="submit"
                            title="ลบนักศึกษา"
                            aria-label={`ลบนักศึกษา ${std.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </ServerActionForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                แสดง {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, totalStudents)} จาก {totalStudents} คน
              </span>
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={`/admin/students?page=${currentPage - 1}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>ก่อนหน้า</span>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-100 text-slate-300 font-semibold">
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>ก่อนหน้า</span>
                  </span>
                )}
                {currentPage < totalPages ? (
                  <Link
                    href={`/admin/students?page=${currentPage + 1}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold"
                  >
                    <span>ถัดไป</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-100 text-slate-300 font-semibold">
                    <span>ถัดไป</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
