import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  createTeacherAction,
  deleteUserAction,
  toggleDepartmentHeadAction,
  updateCourseTrackConfigAction,
} from "@/actions/adminUserActions";
import { ServerActionForm } from "@/components/ServerActionForm";
import { UserPlus, Trash2, ShieldCheck, GraduationCap, SlidersHorizontal } from "lucide-react";

export default async function AdminTeachersPage() {
  const user = await getCurrentUser();
  if (!user || !isSuperAdmin(user)) {
    return <div className="p-8 text-center text-slate-500">เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div>;
  }

  const [teachers, activeTracks] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: { in: ["ADVISOR", "INSTRUCTOR"] },
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        email: true,
        expertise: true,
        isDepartmentHead: true,
        advisedGroups: {
          where: { isLocked: true },
          select: { id: true },
        },
        instructedTracks: {
          where: { term: { isActive: true } },
          select: {
            id: true,
            code: true,
            level: true,
            majorName: true,
            totalWeeks: true,
          },
        },
      },
      orderBy: [{ isDepartmentHead: "desc" }, { role: "asc" }, { name: "asc" }],
    }),
    prisma.courseTrack.findMany({
      where: { term: { isActive: true } },
      include: {
        instructor: { select: { id: true, name: true, isDepartmentHead: true } },
        _count: { select: { groups: true } },
      },
      orderBy: [{ level: "asc" }, { code: "asc" }],
    }),
  ]);

  const currentDeptHead = teachers.find((t) => t.isDepartmentHead) || null;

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
          จัดการรายชื่อคณาจารย์ • หัวหน้าแผนกวิชา • อาจารย์ประจำวิชา 5 สาขา
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          รองรับความยืดหยุ่นเต็มรูปแบบ: แต่งตั้ง/สับเปลี่ยนหัวหน้าแผนกวิชา (ควบหรือไม่ควบประจำวิชาก็ได้) และกำหนดอาจารย์ประจำวิชาแยกตามสาขา
        </p>
      </div>

      {/* SECTION 1: 5 CourseTracks Instructor & Scheduling Mode Configuration */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
          <div>
            <h3 className="text-sm font-black text-slate-800">
              ตั้งค่าอาจารย์ประจำวิชาและรูปแบบการนัดสอบของทั้ง 5 สาขา (CourseTrack Configuration)
            </h3>
            <p className="text-[11px] text-slate-500">
              เมื่อเปลี่ยนตัวอาจารย์ประจำวิชา ระบบจะปรับสิทธิ์ให้อัตโนมัติ (หมายเหตุ: อาจารย์ที่กำลังเป็นที่ปรึกษากลุ่มอยู่จะไม่สามารถถูกตั้งเป็นประจำวิชาซ้อนทับได้)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {activeTracks.map((tr) => (
            <ServerActionForm
              key={tr.id}
              action={updateCourseTrackConfigAction}
              successMessage={`บันทึกการตั้งค่าสาขา ${tr.majorName} เรียบร้อยแล้ว`}
              className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3"
            >
              <input type="hidden" name="trackId" value={tr.id} />
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  {getProgramLevelLabel(tr.level)} ({tr.totalWeeks} สัปดาห์)
                </span>
                <span className="text-[11px] font-bold text-slate-600">
                  {tr._count.groups} กลุ่มโครงงาน
                </span>
              </div>

              <h4 className="text-sm font-black text-slate-900">{tr.majorName}</h4>

              <div>
                <label
                  htmlFor={`track-inst-${tr.id}`}
                  className="block font-bold text-slate-700 mb-1"
                >
                  อาจารย์ประจำวิชาของสาขานี้:
                </label>
                <select
                  id={`track-inst-${tr.id}`}
                  name="instructorId"
                  defaultValue={tr.instructorId || ""}
                  aria-label={`อาจารย์ประจำวิชาของสาขา ${tr.majorName}`}
                  className="w-full p-2 rounded-xl border border-slate-200 bg-white font-semibold"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.isDepartmentHead ? " (หัวหน้าแผนก)" : ""}
                      {t.advisedGroups.length > 0 ? ` [เป็นที่ปรึกษา ${t.advisedGroups.length} กลุ่ม]` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-2xs transition"
              >
                บันทึกการตั้งค่าสาขา {tr.majorName}
              </button>
            </ServerActionForm>
          ))}
        </div>
      </div>

      {/* SECTION 2: Add Teacher & Teachers Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Teacher Form (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-purple-600" />
            <span>เพิ่มอาจารย์ใหม่</span>
          </h3>

          <ServerActionForm
            action={createTeacherAction}
            successMessage="เพิ่มข้อมูลอาจารย์เรียบร้อยแล้ว"
            resetOnSuccess
            className="space-y-3 text-xs"
          >
            <div>
              <label htmlFor="teacher-role" className="block font-bold text-slate-700 mb-1">
                บทบาทเริ่มต้น *
              </label>
              <select
                id="teacher-role"
                name="role"
                required
                aria-label="บทบาทเริ่มต้น"
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
              >
                <option value="ADVISOR">อาจารย์ที่ปรึกษา / กรรมการผู้เชี่ยวชาญ</option>
                <option value="INSTRUCTOR">อาจารย์ประจำวิชา (Course Instructor)</option>
              </select>
            </div>

            <div>
              <label htmlFor="teacher-username" className="block font-bold text-slate-700 mb-1">
                รหัสบัญชี / Username *
              </label>
              <input
                id="teacher-username"
                type="text"
                name="username"
                required
                placeholder="เช่น teacher4 หรือ inst_new"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label htmlFor="teacher-name" className="block font-bold text-slate-700 mb-1">
                ชื่อ-นามสกุล (พร้อมคำนำหน้า) *
              </label>
              <input
                id="teacher-name"
                type="text"
                name="name"
                required
                placeholder="เช่น รศ.ดร.สมชาย สมคิด"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label htmlFor="teacher-expertise" className="block font-bold text-slate-700 mb-1">
                ความเชี่ยวชาญ / สาขาที่ชำนาญ
              </label>
              <input
                id="teacher-expertise"
                type="text"
                name="expertise"
                placeholder="เช่น Web, Cloud, AI, Security"
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div
              className={`p-3 rounded-xl border flex items-start gap-2 ${
                currentDeptHead
                  ? "bg-slate-50 border-slate-200 opacity-75"
                  : "bg-violet-50 border-violet-200"
              }`}
            >
              <input
                type="checkbox"
                name="isDepartmentHead"
                id="isDepartmentHead"
                disabled={Boolean(currentDeptHead)}
                className="rounded mt-0.5"
              />
              <label
                htmlFor="isDepartmentHead"
                className={`font-bold ${
                  currentDeptHead ? "text-slate-500 cursor-not-allowed" : "text-violet-900 cursor-pointer"
                }`}
              >
                ดำรงตำแหน่งหัวหน้าแผนกวิชาด้วย (ลงนาม ทค.1 ด่าน 3/3)
                {currentDeptHead && (
                  <span className="block text-[10px] font-normal text-slate-500 mt-0.5">
                    ขณะนี้ {currentDeptHead.name} เป็นหัวหน้าแผนกอยู่ — ต้องกดถอนตำแหน่งเดิมก่อน
                  </span>
                )}
              </label>
            </div>

            <div>
              <label htmlFor="teacher-password" className="block font-bold text-slate-700 mb-1">
                รหัสผ่านเริ่มต้น
              </label>
              <input
                id="teacher-password"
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
          </ServerActionForm>
        </div>

        {/* Right: Teachers Table (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-purple-600" />
              <span>รายชื่อคณาจารย์ในระบบ ({teachers.length} ท่าน)</span>
            </h3>
          </div>

          {/* Single Department Head Status Banner */}
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              currentDeptHead
                ? "bg-violet-50/80 border-violet-200 text-violet-950"
                : "bg-amber-50 border-amber-200 text-amber-950"
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  currentDeptHead ? "text-violet-700" : "text-amber-600"
                }`}
              />
              <div>
                <span className="font-black">
                  หัวหน้าแผนกวิชาคนปัจจุบัน:{" "}
                  {currentDeptHead ? currentDeptHead.name : "ยังไม่ได้กำหนด"}
                </span>
                <p className="text-[11px] opacity-80">
                  {currentDeptHead
                    ? "กำหนดได้ทีละ 1 ท่านเท่านั้น — หากต้องการเปลี่ยนหัวหน้าแผนก กรุณากด 'ถอนหัวหน้าแผนก' จากท่านเดิมก่อน"
                    : "เลือกกดปุ่ม 'ตั้งเป็นหัวหน้าแผนก' จากรายชื่อด้านล่าง (ได้ 1 ท่าน • เมนูหัวหน้าแผนกจะปรากฏเฉพาะท่านที่ได้รับสิทธิ์)"}
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">ชื่อ-นามสกุล / Username</th>
                  <th className="p-3">บทบาท & ตำแหน่ง</th>
                  <th className="p-3">สาขาที่สอน / กลุ่มที่ดูแล</th>
                  <th className="p-3 text-right">ปรับตำแหน่ง / จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50">
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{t.name}</div>
                      <div className="text-[10px] text-slate-400">
                        username: {t.username} • {t.email}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            t.role === "INSTRUCTOR"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-purple-100 text-purple-800"
                          }`}
                        >
                          {t.role === "INSTRUCTOR"
                            ? "อาจารย์ประจำวิชา"
                            : "ที่ปรึกษา / ผู้เชี่ยวชาญ"}
                        </span>
                        {t.isDepartmentHead && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-200 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            หัวหน้าแผนกวิชา
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">
                      {t.role === "INSTRUCTOR" ? (
                        t.instructedTracks.length > 0 ? (
                          <div className="space-y-0.5">
                            {t.instructedTracks.map((tr) => (
                              <span
                                key={tr.id}
                                className="block text-[11px] font-bold text-emerald-800"
                              >
                                • {getProgramLevelLabel(tr.level)} {tr.majorName} ({tr.totalWeeks}w)
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">ยังไม่ได้ผูกสาขาที่สอน</span>
                        )
                      ) : (
                        <div>
                          <span className="font-bold text-purple-800">
                            ที่ปรึกษา {t.advisedGroups.length} กลุ่ม
                          </span>
                          {t.expertise && (
                            <span className="block text-[10px] text-slate-400 truncate max-w-[200px]">
                              {t.expertise}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {t.isDepartmentHead ? (
                          <ServerActionForm
                            action={toggleDepartmentHeadAction}
                            confirmMessage={`ต้องการถอนตำแหน่งหัวหน้าแผนกวิชาออกจาก "${t.name}" ใช่หรือไม่? (เมนูหัวหน้าแผนกของท่านนี้จะหายไปทันที)`}
                            successMessage={`ถอนตำแหน่งหัวหน้าแผนกวิชาจาก ${t.name} เรียบร้อยแล้ว`}
                            className="inline"
                          >
                            <input type="hidden" name="targetUserId" value={t.id} />
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold border transition bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100"
                            >
                              ถอนหัวหน้าแผนก
                            </button>
                          </ServerActionForm>
                        ) : currentDeptHead ? (
                          <button
                            type="button"
                            disabled
                            title={`ขณะนี้ ${currentDeptHead.name} เป็นหัวหน้าแผนกอยู่ กรุณาถอนตำแหน่งเดิมก่อน`}
                            className="px-2.5 py-1 rounded-lg text-[10px] font-bold border bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed"
                          >
                            มีหัวหน้าแผนกแล้ว
                          </button>
                        ) : (
                          <ServerActionForm
                            action={toggleDepartmentHeadAction}
                            confirmMessage={`ต้องการแต่งตั้ง "${t.name}" เป็นหัวหน้าแผนกวิชา (ลงนาม ทค.1 ด่าน 3/3) ใช่หรือไม่?`}
                            successMessage={`แต่งตั้ง ${t.name} เป็นหัวหน้าแผนกวิชาเรียบร้อยแล้ว`}
                            className="inline"
                          >
                            <input type="hidden" name="targetUserId" value={t.id} />
                            <button
                              type="submit"
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold border transition bg-white text-slate-700 border-slate-200 hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200"
                            >
                              ตั้งเป็นหัวหน้าแผนก
                            </button>
                          </ServerActionForm>
                        )}

                        <ServerActionForm
                          action={deleteUserAction}
                          confirmTitle="ยืนยันการลบอาจารย์"
                          confirmMessage={`ต้องการลบบัญชีอาจารย์ "${t.name}" (${t.username}) ใช่หรือไม่?`}
                          confirmVariant="danger"
                          successMessage="ลบข้อมูลอาจารย์เรียบร้อยแล้ว"
                          className="inline"
                        >
                          <input type="hidden" name="userId" value={t.id} />
                          <button
                            type="submit"
                            title="ลบอาจารย์"
                            aria-label={`ลบอาจารย์ ${t.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </ServerActionForm>
                      </div>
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
