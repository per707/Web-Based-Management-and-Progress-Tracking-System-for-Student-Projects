"use client";

import { useState, useTransition } from "react";
import { advisorRespondAction } from "@/actions/groupAndDefenseActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PdfSignerModal } from "@/components/pdf-signer/PdfSignerModal";
import { getProgramLevelLabel } from "@/lib/permissions";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  FileText,
  Download,
  PenTool,
} from "lucide-react";
import Link from "next/link";

interface AdvisorRequestsClientProps {
  advisorName: string;
  pendingRequests: any[];
  activeGroupsCount: number;
}

export function AdvisorRequestsClient({
  advisorName,
  pendingRequests,
  activeGroupsCount,
}: AdvisorRequestsClientProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    groupId: string;
    accept: boolean;
  } | null>(null);
  const [signingGroup, setSigningGroup] = useState<any | null>(null);

  const handleResponse = (group: any, accept: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const pdfUrl = group?.topicDefense?.tk1FileUrl as string | null | undefined;
    if (accept && pdfUrl && pdfUrl.toLowerCase().endsWith(".pdf")) {
      setSigningGroup(group);
      return;
    }
    setConfirmState({ groupId: group.id, accept });
  };

  const executeResponse = () => {
    if (!confirmState) return;
    const { groupId, accept } = confirmState;
    setConfirmState(null);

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
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.accept
            ? "ยืนยันยอมรับเป็นอาจารย์ที่ปรึกษา"
            : "ยืนยันปฏิเสธคำขอเป็นที่ปรึกษา"
        }
        description={
          confirmState?.accept
            ? "เมื่อกดยอมรับแล้ว กลุ่มโครงงานนี้จะถูกล็อกรายชื่อสมาชิกถาวร และถือว่าผ่านการอนุมัติ ทค.1 ด่านที่ 1/3 ทันที"
            : "ต้องการปฏิเสธคำขอเป็นที่ปรึกษาของกลุ่มนี้ใช่หรือไม่? นักศึกษาจะสามารถเลือกยื่นขออาจารย์ท่านอื่นได้"
        }
        confirmLabel={confirmState?.accept ? "ยืนยันยอมรับกลุ่ม" : "ยืนยันปฏิเสธ"}
        variant={confirmState?.accept ? "primary" : "danger"}
        loading={isPending}
        onConfirm={executeResponse}
        onCancel={() => setConfirmState(null)}
      />
      {signingGroup && signingGroup.topicDefense?.tk1FileUrl && (
        <PdfSignerModal
          open={Boolean(signingGroup)}
          onClose={() => setSigningGroup(null)}
          onSigned={() => {
            setSigningGroup(null);
            setSuccessMsg(
              "ลงนามแบบ ทค.1 และยอมรับเป็นที่ปรึกษาเรียบร้อยแล้ว! นักศึกษาสามารถตรวจสอบไฟล์ฉบับลงนามและกดยื่นต่ออาจารย์ประจำวิชาได้"
            );
          }}
          groupId={signingGroup.id}
          groupCode={signingGroup.projectCode}
          projectTitle={signingGroup.titleTh}
          pdfUrl={signingGroup.topicDefense.tk1FileUrl}
          stage="ADVISOR_ACCEPT"
          signerName={advisorName}
        />
      )}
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
                ดูแลอยู่แล้ว {activeGroupsCount} กลุ่ม
              </span>
              {pendingRequests.length > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 animate-pulse">
                  รอตอบรับ {pendingRequests.length} กลุ่ม
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/projects"
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors shadow-2xs"
          >
            โครงงานในความดูแล ({activeGroupsCount})
          </Link>
          <Link
            href="/review/tier1"
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors shadow-2xs"
          >
            คิวตรวจเอกสาร
          </Link>
          <Link
            href="/settings"
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors shadow-2xs"
          >
            โปรไฟล์และลายเซ็น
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

                  {/* Attached TK1 PDF for advisor review before signing */}
                  {g.topicDefense?.tk1FileUrl ? (
                    <div className="mt-3 p-3 rounded-xl bg-white/90 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-indigo-900 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate">
                            {g.topicDefense.tk1FileName || "ทค.1.pdf"}
                          </span>
                        </span>
                        {g.topicDefense.tk1Note && (
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {g.topicDefense.tk1Note}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={g.topicDefense.tk1FileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold inline-flex items-center gap-1 transition"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>เปิดดู</span>
                        </a>
                        <a
                          href={`${g.topicDefense.tk1FileUrl}?download=1`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>ดาวน์โหลด</span>
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-[11px] text-amber-800">
                      * กลุ่มนี้ยื่นคำขอแบบเดิมโดยยังไม่มีไฟล์ PDF แนบ (สามารถตอบรับได้ตามปกติ)
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-amber-200/60">
                  <button
                    onClick={() => handleResponse(g, true)}
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition flex items-center gap-1.5"
                  >
                    {g.topicDefense?.tk1FileUrl?.toLowerCase().endsWith(".pdf") ? (
                      <>
                        <PenTool className="w-4 h-4" />
                        <span>ยอมรับและลงนาม ทค.1</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>ยอมรับเป็นที่ปรึกษา</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleResponse(g, false)}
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
    </div>
  );
}

