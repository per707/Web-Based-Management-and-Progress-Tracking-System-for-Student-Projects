"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitDeliverableAction, unsubmitDeliverableAction } from "@/actions/submissionActions";
import { getStatusBadge } from "@/lib/workflow";
import {
  UploadCloud,
  FileCheck2,
  FileText,
  AlertTriangle,
  Lock,
  RotateCcw,
  Clock,
  UserCheck,
  CheckCircle,
  ExternalLink,
  Eye,
  Download,
  X,
} from "lucide-react";

interface SubmissionBoxProps {
  taskId: string;
  groupId: string;
  weekNumber?: number | null;
  taskTitle: string;
  isUnlocked: boolean;
  lockReason?: string;
  currentSubmission: any;
  userRole: string;
}

export function SubmissionBox({
  taskId,
  groupId,
  weekNumber = null,
  taskTitle,
  isUnlocked,
  lockReason,
  currentSubmission,
  userRole,
}: SubmissionBoxProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const status = currentSubmission?.status || "DRAFT";
  const badge = getStatusBadge(status);

  // Can unsubmit only if pending review in Tier 1 or Tier 2, not yet approved or drafted
  const canUnsubmit =
    userRole === "STUDENT" &&
    (status === "SUBMITTED_TIER1" || status === "SUBMITTED_TIER2");

  const isSubmittedWaitingReview =
    status === "SUBMITTED_TIER1" || status === "SUBMITTED_TIER2";

  const isApproved = status === "APPROVED";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selected) return;

    const allowed = [".pdf", ".docx"];
    const ext = selected.name.substring(selected.name.lastIndexOf(".")).toLowerCase();
    if (!allowed.includes(ext)) {
      setErrorMsg("อนุญาตเฉพาะไฟล์ .pdf หรือ .docx เท่านั้น");
      setFile(null);
      return;
    }

    if (selected.size > 25 * 1024 * 1024) {
      setErrorMsg("ขนาดไฟล์เกิน 25 MB");
      setFile(null);
      return;
    }

    setFile(selected);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg("กรุณาเลือกไฟล์เอกสารก่อนกดส่ง");
      return;
    }

    const formData = new FormData();
    formData.append("taskId", taskId);
    formData.append("groupId", groupId);
    if (weekNumber) {
      formData.append("weekNumber", weekNumber.toString());
    }
    formData.append("file", file);

    startTransition(async () => {
      const res = await submitDeliverableAction(formData);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ส่งงานเรียบร้อยแล้ว! (เขียนทับไฟล์เดิมและส่งเข้าคิวตรวจ)");
        setFile(null);
        router.refresh();
      }
    });
  };

  const handleUnsubmit = () => {
    if (!currentSubmission?.id) return;
    if (!confirm("คุณต้องการยกเลิกการส่งงานนี้เพื่อนำกลับไปแก้ไขใช่หรือไม่? งานจะถูกดึงออกจากคิวรอตรวจทันที")) {
      return;
    }

    startTransition(async () => {
      const res = await unsubmitDeliverableAction(currentSubmission.id);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ยกเลิกการส่งงานเรียบร้อยแล้ว (สถานะเปลี่ยนเป็นแบบร่าง)");
        router.refresh();
      }
    });
  };

  if (!isUnlocked) {
    return (
      <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center shadow-sm">
        <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-500">
          <Lock className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-slate-800 mb-1">กล่องส่งงานถูกล็อก (Locked)</h3>
        <p className="text-sm text-rose-600 font-medium mb-3">{lockReason || "ยังไม่ผ่านเงื่อนไขการส่ง"}</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          ระบบจะปลดล็อกกล่องส่งงานนี้อัตโนมัติเมื่อขั้นตอนก่อนหน้าได้รับการอนุมัติผ่านสมบูรณ์จากอาจารย์
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      {/* Box Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-slate-800">{taskTitle}</h3>
            {weekNumber && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                สัปดาห์ที่ {weekNumber}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            กลไกกล่องส่งงานเดียว (Single Submission Box): ส่งใหม่เขียนทับไฟล์เดิมเสมอ
          </p>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${badge.colorClass}`}
          >
            <span className={`w-2 h-2 rounded-full ${badge.dotColorClass}`} />
            {badge.label}
          </span>
        </div>
      </div>

      {/* Latest Submitter and File details */}
      {currentSubmission?.filePath && (
        <div className="my-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3 relative">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-bold text-slate-800 break-all select-all">
                    {currentSubmission.fileName || "ไฟล์เอกสารที่ส่ง"}
                  </span>
                </div>
                {/* Explicit Action Buttons: Prevent Accidental Download */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors shadow-2xs cursor-pointer"
                    title="เปิดดูตัวอย่างเอกสาร"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>ดูตัวอย่าง</span>
                  </button>
                  <a
                    href={currentSubmission.filePath}
                    download={currentSubmission.fileName || "submission-file"}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors shadow-2xs"
                    title="ดาวน์โหลดไฟล์ลงเครื่อง"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ดาวน์โหลด</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ส่งล่าสุดโดย:{" "}
                  <strong className="text-slate-700">
                    {currentSubmission.submittedBy?.name || "สมาชิกในกลุ่ม"}
                  </strong>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  เมื่อ:{" "}
                  {currentSubmission.submittedAt
                    ? new Date(currentSubmission.submittedAt).toLocaleString("th-TH")
                    : "-"}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom row: Unsubmit button on left, file size on bottom-right corner */}
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/70 mt-0.5">
            <div>
              {canUnsubmit && (
                <button
                  type="button"
                  onClick={handleUnsubmit}
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ยกเลิกการส่ง (Unsubmit / Recall)</span>
                </button>
              )}
            </div>
            <div className="text-xs text-slate-500 font-mono bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs ml-auto">
              ขนาดไฟล์: {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB
            </div>
          </div>
        </div>
      )}

      {/* Form Error / Success Alerts */}
      {errorMsg && (
        <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Upload Box (Closed while waiting for review, visible again after unsubmit) */}
      {isApproved ? (
        <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <strong className="font-bold">งานนี้ได้รับการอนุมัติผ่านสมบูรณ์แล้ว!</strong>
            <p className="text-emerald-700 mt-0.5">
              ผ่านการตรวจจากทั้งอาจารย์ที่ปรึกษาและอาจารย์ประจำวิชาเรียบร้อยแล้ว ระบบได้ปลดล็อกงานขั้นตอนถัดไปให้กลุ่มของท่านแล้ว
            </p>
          </div>
        </div>
      ) : isSubmittedWaitingReview ? null : userRole === "STUDENT" ? (
        <form onSubmit={handleSubmit} className="mt-4">
          <div className="border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-6 text-center transition-colors bg-white hover:bg-indigo-50/20 relative">
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={handleFileChange}
              disabled={isPending}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="w-12 h-12 rounded-full bg-indigo-50 flex items-center justify-center mx-auto mb-3 text-indigo-600">
              <UploadCloud className="w-6 h-6" />
            </div>
            {file ? (
              <div>
                <p className="text-sm font-bold text-indigo-700">{file.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {(file.size / 1024 / 1024).toFixed(2)} MB - พร้อมส่งเข้าคิวตรวจ
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-slate-700">
                  ลากไฟล์มาวางที่นี่ หรือ <span className="text-indigo-600 underline">คลิกเพื่อเลือกไฟล์</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  รองรับเฉพาะ .pdf และ .docx (ขนาดไม่เกิน 25 MB)
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
            <p className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded border border-amber-200">
              {currentSubmission?.filePath
                ? "⚠️ การกดส่งจะเขียนทับไฟล์เดิมในกล่องนี้ และส่งเข้าสู่กระบวนการพิจารณาของอาจารย์"
                : "ℹ️ เมื่อกดส่ง เอกสารจะถูกส่งให้อาจารย์ที่ปรึกษาพิจารณากลั่นกรองขั้นต้น"}
            </p>
            <button
              type="submit"
              disabled={!file || isPending}
              className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
            >
              {isPending
                ? "กำลังบันทึกและส่งไฟล์..."
                : currentSubmission?.filePath
                ? "ส่งไฟล์ใหม่ (เขียนทับ)"
                : "ส่งเอกสาร"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Preview Modal */}
      {isPreviewOpen && currentSubmission?.filePath && (
        <div
          onClick={() => setIsPreviewOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-800 truncate max-w-md">
                    {currentSubmission.fileName || "เอกสารโครงงาน"}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB • ตัวอย่างเอกสาร
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={currentSubmission.filePath}
                  download={currentSubmission.fileName || "file"}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                  title="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 p-4 bg-slate-100 overflow-auto flex items-center justify-center min-h-[420px]">
              {currentSubmission.filePath.toLowerCase().endsWith(".pdf") ||
              currentSubmission.fileName?.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  src={currentSubmission.filePath}
                  className="w-full h-[70vh] rounded-xl bg-white border border-slate-200 shadow-inner"
                  title="PDF Preview"
                />
              ) : (
                <div className="max-w-md w-full bg-white p-6 rounded-2xl border border-slate-200 shadow-sm text-center">
                  <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-100">
                    <FileText className="w-8 h-8" />
                  </div>
                  <h5 className="text-base font-bold text-slate-800 mb-1 break-all">
                    {currentSubmission.fileName || "เอกสาร Word (.docx)"}
                  </h5>
                  <p className="text-xs text-slate-500 mb-4">
                    ไฟล์ประเภท Microsoft Word (.docx) • ขนาด {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB
                  </p>
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800 space-y-1.5 mb-5">
                    <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      คำแนะนำเกี่ยวกับการดูตัวอย่าง (Preview):
                    </p>
                    <p className="text-[11px] leading-relaxed text-amber-800">
                      เว็บเบราว์เซอร์ไม่สามารถเปิดอ่านไฟล์ .docx ได้ในตัวเหมือน PDF แนะนำให้นักศึกษาแปลงเอกสารเป็น <strong>PDF (.pdf)</strong> ก่อนส่ง เพื่อให้เปิดอ่านพรีวิวบนเว็บได้ทันทีและจัดหน้ากระดาษตรงตามมาตรฐาน
                    </p>
                  </div>
                  <a
                    href={currentSubmission.filePath}
                    download={currentSubmission.fileName || "document.docx"}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>ดาวน์โหลดไฟล์เพื่อเปิดใน Word</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

