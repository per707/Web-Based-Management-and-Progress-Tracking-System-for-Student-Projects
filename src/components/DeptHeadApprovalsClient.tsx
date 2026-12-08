"use client";

import { useState, useTransition } from "react";
import { deptHeadReviewTk1Action } from "@/actions/groupAndDefenseActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ExpandableText } from "@/components/ExpandableText";
import { PdfSignerModal } from "@/components/pdf-signer/PdfSignerModal";
import { getProgramLevelLabel } from "@/lib/permissions";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Download,
  PenTool,
  Users,
  UserCheck,
  AlertTriangle,
  ShieldCheck,
  FolderOpen,
} from "lucide-react";

interface DeptHeadApprovalsClientProps {
  signerName: string;
  pendingGroups: any[];
  reviewedGroups: any[];
}

export function DeptHeadApprovalsClient({
  signerName,
  pendingGroups,
  reviewedGroups,
}: DeptHeadApprovalsClientProps) {
  const [activeTab, setActiveTab] = useState<"PENDING" | "HISTORY">("PENDING");
  const [comments, setComments] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [signingGroup, setSigningGroup] = useState<any | null>(null);
  const [confirmState, setConfirmState] = useState<{
    groupId: string;
    decision: "APPROVE" | "REQUEST_CHANGES";
    comment: string;
  } | null>(null);

  const handleDecision = (group: any, decision: "APPROVE" | "REQUEST_CHANGES") => {
    const comment = (comments[group.id] || "").trim();
    if (decision === "REQUEST_CHANGES" && !comment) {
      setErrorMsg("กรุณาระบุเหตุผลหรือสิ่งที่ต้องแก้ไขก่อนส่งกลับ");
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    const pdfUrl = group?.topicDefense?.tk1FileUrl as string | null | undefined;
    if (decision === "APPROVE" && pdfUrl && pdfUrl.toLowerCase().endsWith(".pdf")) {
      setSigningGroup(group);
      return;
    }

    setConfirmState({ groupId: group.id, decision, comment });
  };

  const executeDecision = () => {
    if (!confirmState) return;
    const { groupId, decision, comment } = confirmState;
    setConfirmState(null);

    const fd = new FormData();
    fd.append("groupId", groupId);
    fd.append("decision", decision);
    if (comment) fd.append("comment", comment);

    startTransition(async () => {
      const res = await deptHeadReviewTk1Action(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          decision === "APPROVE"
            ? "ลงนามอนุมัติหัวข้อ ทค.1 (ระดับหัวหน้าแผนก) เรียบร้อยแล้ว! ระบบปลดล็อกสิทธิ์เข้าสอบหัวข้อให้กลุ่มแล้ว"
            : "ส่งคำร้อง ทค.1 กลับให้นักศึกษาแก้ไขเรียบร้อยแล้ว (เมื่อนักศึกษาส่งใหม่จะส่งตรงกลับมาที่คิวหัวหน้าแผนก)"
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.decision === "APPROVE"
            ? "ยืนยันอนุมัติ ทค.1 (ระดับหัวหน้าแผนก)"
            : "ยืนยันส่งกลับแก้ไข ทค.1"
        }
        description={
          confirmState?.decision === "APPROVE"
            ? "ยืนยันอนุมัติคำร้องแบบ ทค.1 เพื่อปลดล็อกสิทธิ์การสอบเสนอหัวข้อให้กลุ่มนี้ใช่หรือไม่?"
            : `ต้องการส่งกลับให้นักศึกษาแก้ไขตามความเห็น: "${confirmState?.comment}" ใช่หรือไม่? (เมื่อนักศึกษาแก้ไขแล้วจะส่งตรงกลับมาที่คิวหัวหน้าแผนก)`
        }
        confirmLabel={confirmState?.decision === "APPROVE" ? "ยืนยันอนุมัติ" : "ส่งกลับแก้ไข"}
        variant={confirmState?.decision === "APPROVE" ? "primary" : "danger"}
        loading={isPending}
        onConfirm={executeDecision}
        onCancel={() => setConfirmState(null)}
      />

      {signingGroup && signingGroup.topicDefense?.tk1FileUrl && (
        <PdfSignerModal
          open={Boolean(signingGroup)}
          onClose={() => setSigningGroup(null)}
          onSigned={() => {
            setSigningGroup(null);
            setSuccessMsg(
              "ประทับลายเซ็นและอนุมัติแบบ ทค.1 ครบ 3/3 (ระดับหัวหน้าแผนก) เรียบร้อยแล้ว! ระบบปลดล็อกสิทธิ์เข้าสอบหัวข้อให้กลุ่มแล้ว"
            );
          }}
          groupId={signingGroup.id}
          groupCode={signingGroup.projectCode}
          projectTitle={signingGroup.titleTh}
          pdfUrl={signingGroup.topicDefense.tk1FileUrl}
          stage="DEPT_HEAD_APPROVE"
          signerName={signerName}
          defaultComment={comments[signingGroup.id] || ""}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
              งานอนุมัติระดับหัวหน้าแผนกวิชา (Department Head Approval Queue)
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            คิวลงนามอนุมัติแบบเสนอหัวข้อ (ทค.1)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            รายการคำร้อง ทค.1 ที่ผ่านความเห็นชอบจากอาจารย์ที่ปรึกษา (1/3) และอาจารย์ประจำวิชา (2/3) แล้ว — เมื่อท่านอนุมัติครบ 3/3 กลุ่มจึงจะมีสิทธิ์เข้าสอบเสนอหัวข้อ
          </p>
        </div>

        <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("PENDING")}
            className={`px-3.5 py-2 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === "PENDING"
                ? "bg-white text-amber-800 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>รออนุมัติ ({pendingGroups.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("HISTORY")}
            className={`px-3.5 py-2 rounded-lg transition flex items-center gap-1.5 ${
              activeTab === "HISTORY"
                ? "bg-white text-slate-800 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>ประวัติการพิจารณา ({reviewedGroups.length})</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {activeTab === "PENDING" ? (
        pendingGroups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2 shadow-2xs">
            <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
            <h3 className="text-sm font-bold text-slate-800">ไม่มีคำร้อง ทค.1 ค้างลงนาม</h3>
            <p className="text-xs text-slate-500">
              รายการที่ผ่านการอนุมัติจากอาจารย์ที่ปรึกษาและอาจารย์ประจำวิชาจะมาปรากฏที่นี่โดยอัตโนมัติ
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingGroups.map((g) => {
              const def = g.topicDefense;
              return (
                <div
                  key={g.id}
                  className="bg-white border border-amber-200/90 rounded-2xl p-5 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                          {g.projectCode || "NO-CODE"}
                        </span>
                        {g.track && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                            {getProgramLevelLabel(g.track.level)} • {g.track.majorName} ({g.track.totalWeeks} สัปดาห์)
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                          รอหัวหน้าแผนกอนุมัติ (ด่าน 3/3)
                        </span>
                      </div>
                      <h3 className="text-base font-black text-slate-900 mt-1.5">{g.titleTh}</h3>
                      {g.titleEn && <p className="text-xs text-slate-400 italic">{g.titleEn}</p>}
                    </div>

                    <Link
                      href={`/projects/${g.id}`}
                      className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>ดูข้อมูลกลุ่ม</span>
                    </Link>
                  </div>

                  {/* Approver Trail + Members */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                        1/3 อาจารย์ที่ปรึกษา
                      </span>
                      <strong className="text-emerald-950 flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                        {g.advisor?.name || "-"} (ตอบรับแล้ว ✓)
                      </strong>
                    </div>

                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                        2/3 อาจารย์ประจำวิชา
                      </span>
                      <strong className="text-emerald-950 block">
                        {g.track?.instructor?.name || "-"} (อนุมัติแล้ว ✓)
                      </strong>
                      {def?.tk1InstructorComment && (
                        <p className="text-[11px] text-emerald-800 italic">
                          &quot;{def.tk1InstructorComment}&quot;
                        </p>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                        <Users className="w-3 h-3" /> สมาชิกในกลุ่ม ({g.members?.length || 0} คน)
                      </span>
                      <p className="text-slate-700 font-medium leading-relaxed">
                        {g.members
                          ?.map(
                            (m: any) =>
                              `${m.user?.name}${
                                m.roleInGroup === "LEADER" ? " (หัวหน้า)" : ""
                              }`
                          )
                          .join(", ")}
                      </p>
                    </div>
                  </div>

                  {/* Student Submission Info & Attached TK1 File */}
                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0 flex-1">
                      <span className="font-bold text-indigo-950 block">รายละเอียดที่นักศึกษายื่นประกอบ ทค.1:</span>
                      <ExpandableText
                        text={def?.tk1Note || "ยื่นขออนุมัติหัวข้อโครงงานตามแบบ ทค.1"}
                        modalTitle="รายละเอียดที่นักศึกษายื่นประกอบ ทค.1"
                        maxLines={2}
                        className="text-xs text-slate-700"
                      />
                    </div>
                    {def?.tk1FileUrl ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={def.tk1FileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-50 shadow-2xs"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{def.tk1FileName || "ทค.1.pdf"}</span>
                        </a>
                        <a
                          href={`${def.tk1FileUrl}?download=1`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 shadow-2xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>ดาวน์โหลด</span>
                        </a>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">ไม่ได้แนบไฟล์เพิ่มเติม</span>
                    )}
                  </div>

                  {/* Dept Head Comment + Actions */}
                  <div className="pt-2 space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          ความเห็นหัวหน้าแผนกวิชา (บังคับกรอกกรณีส่งกลับแก้ไข):
                        </label>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {(comments[g.id] || "").length}/{MAX_COMMENT_LENGTH}
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={MAX_COMMENT_LENGTH}
                        value={comments[g.id] || ""}
                        onChange={(e) =>
                          setComments((prev) => ({ ...prev, [g.id]: e.target.value }))
                        }
                        placeholder="เช่น เห็นชอบหัวข้อโครงงาน อนุญาตให้ดำเนินการสอบเสนอหัวข้อ..."
                        className="w-full p-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDecision(g, "REQUEST_CHANGES")}
                        className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-1.5 transition"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>ไม่อนุมัติ / ส่งกลับให้แก้ไข</span>
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDecision(g, "APPROVE")}
                        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition"
                      >
                        {def?.tk1FileUrl?.toLowerCase().endsWith(".pdf") ? (
                          <>
                            <PenTool className="w-3.5 h-3.5" />
                            <span>ลงนามและอนุมัติ ทค.1 (ปลดล็อกสิทธิ์สอบ)</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isPending ? "กำลังบันทึก..." : "อนุมัติ ทค.1 (ปลดล็อกสิทธิ์สอบ)"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3">
          {reviewedGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400">
              ยังไม่มีประวัติการพิจารณา ทค.1
            </div>
          ) : (
            reviewedGroups.map((g) => {
              const def = g.topicDefense;
              const isApproved = def?.tk1Status === "APPROVED";
              return (
                <div
                  key={g.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono">
                        {g.projectCode}
                      </span>
                      {g.track && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                          {getProgramLevelLabel(g.track.level)} {g.track.majorName}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isApproved
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {isApproved ? "✓ อนุมัติแล้ว" : "ส่งกลับแก้ไข"}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-800 mt-1">{g.titleTh}</h4>
                    {def?.tk1DeptHeadComment && (
                      <div className="mt-1 italic text-slate-500">
                        <span className="font-semibold not-italic">ความเห็นหัวหน้าแผนก: </span>
                        <ExpandableText
                          text={def.tk1DeptHeadComment}
                          modalTitle="ความเห็นหัวหน้าแผนกวิชา"
                          maxLines={2}
                          quote
                          className="text-xs text-slate-500"
                        />
                      </div>
                    )}
                  </div>
                  <Link
                    href={`/projects/${g.id}`}
                    className="font-bold text-indigo-600 hover:underline"
                  >
                    ดูโครงงาน →
                  </Link>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
