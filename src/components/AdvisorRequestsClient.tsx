"use client";

import { useState, useTransition } from "react";
import { advisorRespondAction } from "@/actions/groupAndDefenseActions";
import { getProgramLevelLabel } from "@/lib/permissions";
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Printer,
  ChevronRight,
  BookOpen,
  CalendarCheck,
} from "lucide-react";
import Link from "next/link";

interface AdvisorRequestsClientProps {
  advisorName: string;
  pendingRequests: any[];
  activeGroups: any[];
}

export function AdvisorRequestsClient({
  advisorName,
  pendingRequests,
  activeGroups,
}: AdvisorRequestsClientProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleResponse = (groupId: string, accept: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await advisorRespondAction(groupId, accept);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          accept
            ? "ยอมรับเป็นที่ปรึกษาโครงงานเรียบร้อยแล้ว (กลุ่มถูกล็อกสมาชิกอัตโนมัติ)"
            : "ปฏิเสธคำขอเรียบร้อยแล้ว (นักศึกษาจะได้รับแจ้งเตือนเพื่อยื่นขอใหม่)"
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Advisor Workload & Quota Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-lg shrink-0">
            👨‍🏫
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
              สถานะการดูแลโครงงาน • {advisorName}
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-sm font-bold text-slate-800">
                ดูแลอยู่แล้ว {activeGroups.length} กลุ่ม
              </span>
              {pendingRequests.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 animate-pulse">
                  รอตอบรับ {pendingRequests.length} กลุ่ม
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/review/tier1"
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors shadow-2xs"
          >
            รายการรอพิจารณาเอกสาร
          </Link>
          <Link
            href="/advisor/profile"
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors shadow-2xs"
          >
            ตั้งค่าความเชี่ยวชาญ
          </Link>
        </div>
      </div>

      {/* 1. Pending Requests Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-amber-500 animate-pulse" />
            <h3 className="text-base font-bold text-slate-800">
              คำขอเป็นที่ปรึกษาที่รอการตอบรับ ({pendingRequests.length} กลุ่ม)
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            * โปรดพูดคุยตกลงรายละเอียดกับนักศึกษาก่อนกดยอมรับ
          </span>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            ไม่มีคำขอเป็นที่ปรึกษาที่รอดำเนินการในขณะนี้
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map((g) => (
              <div
                key={g.id}
                className="p-5 rounded-2xl border border-amber-200 bg-amber-50/20 hover:bg-amber-50/30 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-indigo-700 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200">
                      {g.projectCode}
                    </span>
                    {g.track && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        {getProgramLevelLabel(g.track.level)} • {g.track.majorName} ({g.track.totalWeeks} สัปดาห์)
                      </span>
                    )}
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      ⏰ รอท่านกดยืนยันในระบบ
                    </span>
                  </div>

                  <h4 className="text-base font-bold text-slate-800 mt-1">{g.titleTh}</h4>
                  {g.titleEn && (
                    <p className="text-xs text-slate-500 font-light mt-0.5">{g.titleEn}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">สมาชิกในกลุ่ม:</span>
                    {g.members.map((m: any) => (
                      <span
                        key={m.id}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium"
                      >
                        {m.user.name} ({m.user.studentCode || m.roleInGroup})
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-amber-200/60">
                  <button
                    onClick={() => handleResponse(g.id, true)}
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ยอมรับเป็นที่ปรึกษา</span>
                  </button>

                  <button
                    onClick={() => handleResponse(g.id, false)}
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 shadow-xs transition flex items-center gap-1.5"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>ปฏิเสธคำขอ</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Active Advised Projects Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-purple-600" />
            <h3 className="text-base font-bold text-slate-800">
              โครงงานในความดูแลที่ตอบรับแล้ว ({activeGroups.length} กลุ่ม)
            </h3>
          </div>
          <Link
            href="/review/tier1"
            className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
          >
            ไปยังรายการรอพิจารณา <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {activeGroups.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            ยังไม่มีโครงงานที่ตอบรับเป็นที่ปรึกษา
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeGroups.map((g) => {
              const def = g.topicDefense;
              const isDefensePassed = def?.status === "PASSED";
              const isCond = def?.status === "CONDITIONAL_PASSED";
              const isSched = def?.status === "SCHEDULED";
              const tk1 = def?.tk1Status || "NOT_SUBMITTED";
              const approvedSubmissions = g.submissions.filter(
                (s: any) => s.status === "APPROVED"
              ).length;

              const statusLabel = isDefensePassed
                ? "✓ ผ่านสอบหัวข้อแล้ว"
                : isCond
                ? "⚠️ รอท่านรับรองงานแก้เงื่อนไข"
                : isSched
                ? "📅 มีตารางสอบหัวข้อแล้ว"
                : tk1 === "APPROVED"
                ? "ทค.1 ครบ 3/3 • พร้อมนัดสอบ"
                : tk1 === "PENDING_DEPT_HEAD"
                ? "ทค.1: รอหัวหน้าแผนก (3/3)"
                : tk1 === "PENDING_INSTRUCTOR"
                ? "ทค.1: รอประจำวิชา (2/3)"
                : tk1.startsWith("CHANGES_REQUESTED")
                ? "⚠️ ทค.1 ถูกส่งกลับแก้ไข"
                : "รอนักศึกษายื่นแบบ ทค.1";

              return (
                <div
                  key={g.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-purple-300 transition shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-indigo-700 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200">
                          {g.projectCode}
                        </span>
                        {g.track && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                            {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDefensePassed
                            ? "bg-emerald-100 text-emerald-800"
                            : isCond || tk1.startsWith("CHANGES_REQUESTED")
                            ? "bg-rose-100 text-rose-800"
                            : isSched
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-800 line-clamp-2">{g.titleTh}</h4>
                    {g.titleEn && (
                      <p className="text-xs text-slate-400 truncate mt-0.5">{g.titleEn}</p>
                    )}

                    <div className="mt-3 text-xs text-slate-500">
                      <span className="font-semibold text-slate-600">สมาชิก: </span>
                      {g.members.map((m: any) => m.user.name).join(", ")}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      งานที่ผ่านการอนุมัติ: <strong>{approvedSubmissions} ชิ้น</strong>
                    </span>
                    <Link
                      href={`/projects/${g.id}`}
                      className="text-xs font-bold text-purple-700 hover:underline flex items-center gap-1"
                    >
                      เปิดดูเอกสารกลุ่มนี้ →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

