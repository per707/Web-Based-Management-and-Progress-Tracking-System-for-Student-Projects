import { getCurrentUser } from "@/lib/auth";
import { getProgramLevelLabel, isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import {
  ShieldAlert,
  ShieldCheck,
  ArrowRight,
  Users,
  CheckCircle2,
  Clock,
  FolderOpen,
  FileCheck2,
  Award,
} from "lucide-react";

export default async function DeptHeadDashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!isDepartmentHeadUser(user) && !isSuperAdmin(user)) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-3 bg-white border border-slate-200 rounded-2xl shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-800">
          เฉพาะหัวหน้าแผนกวิชาหรือผู้ดูแลระบบเท่านั้น
        </h3>
        <p className="text-xs text-slate-500">
          หน้านี้ใช้สำหรับดูภาพรวมโครงงานและติดตามการอนุมัติเอกสารระดับแผนกวิชา
        </p>
      </div>
    );
  }

  const [
    tracks,
    trackGroupStats,
    totalGroups,
    pendingDeptHeadTotalCount,
    pendingDeptHeadGroups,
    tk1ApprovedCount,
    defensePassedCount,
  ] = await Promise.all([
    prisma.courseTrack.findMany({
      where: { term: { isActive: true } },
      include: {
        instructor: { select: { id: true, name: true } },
      },
      orderBy: [{ level: "asc" }, { code: "asc" }],
    }),
    prisma.$queryRaw<
      Array<{
        trackId: string;
        totalCount: number;
        pendingDeptCount: number;
        tk1ApprovedCount: number;
        passedCount: number;
      }>
    >`
      SELECT
        pg."trackId" AS "trackId",
        COUNT(*)::int AS "totalCount",
        COUNT(*) FILTER (WHERE td."tk1Status" = 'PENDING_DEPT_HEAD')::int AS "pendingDeptCount",
        COUNT(*) FILTER (WHERE td."tk1Status" = 'APPROVED')::int AS "tk1ApprovedCount",
        COUNT(*) FILTER (WHERE td."status" = 'PASSED')::int AS "passedCount"
      FROM "ProjectGroup" pg
      LEFT JOIN "TopicDefense" td ON td."groupId" = pg."id"
      WHERE pg."trackId" IS NOT NULL
      GROUP BY pg."trackId"
    `,
    prisma.projectGroup.count(),
    prisma.topicDefense.count({
      where: { tk1Status: "PENDING_DEPT_HEAD" },
    }),
    prisma.projectGroup.findMany({
      where: {
        topicDefense: { tk1Status: "PENDING_DEPT_HEAD" },
      },
      include: {
        advisor: { select: { name: true } },
        track: { select: { level: true, majorName: true } },
        topicDefense: { select: { tk1SubmittedAt: true, tk1FileUrl: true } },
      },
      orderBy: { updatedAt: "asc" },
      take: 8,
    }),
    prisma.topicDefense.count({
      where: { tk1Status: "APPROVED" },
    }),
    prisma.topicDefense.count({
      where: { status: "PASSED" },
    }),
  ]);

  const pendingDeptHeadCount = pendingDeptHeadTotalCount;
  const trackStatsMap = new Map(trackGroupStats.map((s) => [s.trackId, s]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-600" />
            <span className="text-xs font-bold text-violet-700 uppercase tracking-wider">
              หัวหน้าแผนกวิชา (Department Head Workspace)
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            แดชบอร์ดภาพรวมแผนกวิชา ({tracks.length} สาขา)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ติดตามสถานะโครงงานนักศึกษาทุกสาขาในแผนกวิชา และจัดการคิวลงนามแบบ ทค.1 (ด่าน 3/3)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dept-head/approvals"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-violet-600 hover:bg-violet-700 text-white shadow-xs transition"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>คิวลงนาม ทค.1 ({pendingDeptHeadCount})</span>
          </Link>
          <Link
            href="/dept-head/projects"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs transition"
          >
            <FolderOpen className="w-4 h-4 text-violet-600" />
            <span>คลังโครงงานทั้งแผนก</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/dept-head/approvals"
          className="bg-white rounded-2xl border border-violet-200 p-5 shadow-xs hover:border-violet-400 hover:shadow-sm transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-violet-700">รอลงนาม ทค.1 (ด่าน 3/3)</span>
            <Clock
              className={`w-4 h-4 ${
                pendingDeptHeadCount > 0 ? "text-amber-500 animate-pulse" : "text-slate-300"
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-violet-900">{pendingDeptHeadCount}</span>
            <span className="text-xs text-slate-500 font-medium">กลุ่ม</span>
          </div>
          <span className="text-[11px] font-bold text-violet-600 inline-flex items-center gap-1 mt-2">
            ไปหน้าลงนามอนุมัติ <ArrowRight className="w-3 h-3" />
          </span>
        </Link>

        <Link
          href="/dept-head/projects"
          className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-indigo-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">กลุ่มโครงงานทั้งแผนก</span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-800">{totalGroups}</span>
            <span className="text-xs text-slate-500 font-medium">กลุ่ม</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 block mt-2">
            ครอบคลุม {tracks.length} สาขา/ระดับชั้น
          </span>
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">อนุมัติ ทค.1 ครบ 3/3 แล้ว</span>
            <FileCheck2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-blue-900">{tk1ApprovedCount}</span>
            <span className="text-xs text-slate-500 font-medium">กลุ่ม</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 block mt-2">
            พร้อมเข้าสอบนำเสนอหัวข้อ
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">ผ่านการสอบหัวข้อแล้ว</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-emerald-800">{defensePassedCount}</span>
            <span className="text-xs text-slate-500 font-medium">กลุ่ม</span>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 block mt-2">
            {totalGroups > 0
              ? `คิดเป็น ${Math.round((defensePassedCount / totalGroups) * 100)}% ของแผนก`
              : "ยังไม่มีกลุ่มโครงงาน"}
          </span>
        </div>
      </div>

      {/* 5 Tracks Breakdown */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-black text-slate-800">
              ภาพรวมความก้าวหน้าแยกรายสาขา ({tracks.length} สาขา)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              แสดงผู้สอนประจำวิชา จำนวนกลุ่ม คิวรอหัวหน้าแผนก และสถานะผ่านสอบหัวข้อของแต่ละสาขา
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {tracks.map((tr) => {
            const stats = trackStatsMap.get(tr.id);
            const countTotal = stats?.totalCount ?? 0;
            const countPendingDept = stats?.pendingDeptCount ?? 0;
            const countTk1Approved = stats?.tk1ApprovedCount ?? 0;
            const countPassed = stats?.passedCount ?? 0;

            return (
              <div
                key={tr.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800">
                    {getProgramLevelLabel(tr.level)} • {tr.totalWeeks} สัปดาห์
                  </span>
                  <span className="text-[11px] font-black text-slate-700">
                    {countTotal} กลุ่ม
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-black text-slate-900">{tr.majorName}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    อาจารย์ประจำวิชา:{" "}
                    <strong className="text-slate-700">
                      {tr.instructor?.name || "ยังไม่ระบุ"}
                    </strong>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center pt-2 border-t border-slate-200/70">
                  <div className="p-2 rounded-xl bg-white border border-slate-200/80">
                    <div className="text-[10px] text-slate-400 font-semibold">รอแผนก</div>
                    <div
                      className={`text-sm font-black ${
                        countPendingDept > 0 ? "text-amber-600" : "text-slate-600"
                      }`}
                    >
                      {countPendingDept}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200/80">
                    <div className="text-[10px] text-slate-400 font-semibold">ทค.1 ผ่าน</div>
                    <div className="text-sm font-black text-blue-700">{countTk1Approved}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200/80">
                    <div className="text-[10px] text-slate-400 font-semibold">สอบผ่าน</div>
                    <div className="text-sm font-black text-emerald-700">{countPassed}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Pending Approvals Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-violet-600" />
            <h3 className="text-sm font-black text-slate-800">
              รายการแบบ ทค.1 รอหัวหน้าแผนกลงนามด่วน ({pendingDeptHeadCount})
            </h3>
          </div>
          <Link
            href="/dept-head/approvals"
            className="text-xs font-bold text-violet-700 hover:underline inline-flex items-center gap-1"
          >
            <span>ดูทั้งหมดและลงนาม</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {pendingDeptHeadGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 opacity-75" />
            <span className="font-semibold text-slate-600">ไม่มีคำร้อง ทค.1 ค้างลงนามในขณะนี้</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingDeptHeadGroups.map((g) => (
              <div
                key={g.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {g.projectCode || "PRJ"}
                    </span>
                    {g.track && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {getProgramLevelLabel(g.track.level)} {g.track.majorName}
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-slate-800 mt-1 truncate">{g.titleTh}</p>
                  <p className="text-[11px] text-slate-500">
                    ที่ปรึกษา: {g.advisor?.name || "-"}
                  </p>
                </div>

                <Link
                  href="/dept-head/approvals"
                  className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shrink-0 transition"
                >
                  ไปลงนาม ทค.1
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
