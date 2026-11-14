"use client";

import { useState, useTransition } from "react";
import { advisorRespondAction } from "@/actions/groupAndDefenseActions";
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
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-indigo-700 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200">
                      {g.projectCode}
                    </span>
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
            เปิดคิวตรวจด่าน 1 <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {activeGroups.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            ยังไม่มีโครงงานที่ตอบรับเป็นที่ปรึกษา
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeGroups.map((g) => {
              const isDefensePassed = g.topicDefense?.status === "PASSED";
              const approvedSubmissions = g.submissions.filter(
                (s: any) => s.status === "APPROVED"
              ).length;

              return (
                <div
                  key={g.id}
                  className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-purple-300 transition shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-indigo-700 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200">
                        {g.projectCode}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isDefensePassed
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isDefensePassed ? "✓ ผ่านสอบหัวข้อแล้ว" : "รอนำเสนอหัวข้อ"}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-800 line-clamp-2">{g.titleTh}</h4>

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

