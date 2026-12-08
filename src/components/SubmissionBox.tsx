"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { submitDeliverableAction, unsubmitDeliverableAction } from "@/actions/submissionActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";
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
  Eye,
  Download,
  ExternalLink,
  Info,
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
  pdfOnly?: boolean;
  lateBannerText?: string | null;
  signedBackupUrl?: string | null;
  requiresSignedConfirm?: boolean;
  isMarkedLate?: boolean;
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
  pdfOnly = false,
  lateBannerText = null,
  signedBackupUrl = null,
  requiresSignedConfirm = false,
  isMarkedLate = false,
}: SubmissionBoxProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [showUnsubmitConfirm, setShowUnsubmitConfirm] = useState(false);
  const [signedPreserveConfirmed, setSignedPreserveConfirmed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const status = currentSubmission?.status || "DRAFT";
  const badge = getStatusBadge(status);

  const hasTier2ChangesHistory =
    Array.isArray(currentSubmission?.feedbacks) &&
    currentSubmission.feedbacks.some(
      (f: any) => f.reviewerTier === 2 && f.action === "REQUEST_CHANGES"
    );

  const canUnsubmit =
    userRole === "STUDENT" &&
    (status === "SUBMITTED_TIER1" ||
      (status === "SUBMITTED_TIER2" && hasTier2ChangesHistory));

  const isSubmittedWaitingReview =
    status === "SUBMITTED_TIER1" || status === "SUBMITTED_TIER2";

  const isApproved = status === "APPROVED";

  const validateAndSelectFile = (selected: File | undefined) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selected) return;

    const lastDot = selected.name.lastIndexOf(".");
    const ext = lastDot >= 0 ? selected.name.substring(lastDot).toLowerCase() : "";
    const allowed = pdfOnly ? [".pdf"] : [".pdf", ".docx"];
    if (!allowed.includes(ext)) {
      setErrorMsg(
        pdfOnly
          ? "อนุญาตเฉพาะไฟล์ .pdf เท่านั้น เพื่อรองรับการลงนามอิเล็กทรอนิกส์"
          : "อนุญาตเฉพาะไฟล์ .pdf หรือ .docx เท่านั้น"
      );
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndSelectFile(e.target.files?.[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isPending) return;
    validateAndSelectFile(e.dataTransfer.files?.[0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg("กรุณาเลือกไฟล์เอกสารก่อนกดส่ง");
      return;
    }
    if (requiresSignedConfirm && !signedPreserveConfirmed) {
      setErrorMsg("กรุณาติ๊กยืนยันว่าไฟล์ที่ส่งใหม่ยังคงลายเซ็นอาจารย์ที่ปรึกษาครบถ้วนแล้ว");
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
        setSuccessMsg(
          status === "CHANGES_REQUESTED_TIER2"
            ? "ส่งไฟล์แก้ไขเรียบร้อยแล้ว ระบบส่งตรงกลับไปยังอาจารย์ประจำวิชาพิจารณา"
            : "ส่งงานเรียบร้อยแล้ว และนำเข้าสู่คิวรอตรวจของอาจารย์"
        );
        setFile(null);
        setSignedPreserveConfirmed(false);
      }
    });
  };

  const handleUnsubmit = () => {
    if (!currentSubmission?.id) return;
    setShowUnsubmitConfirm(true);
  };

  const confirmUnsubmit = () => {
    if (!currentSubmission?.id) return;
    setShowUnsubmitConfirm(false);
    startTransition(async () => {
      const res = await unsubmitDeliverableAction(currentSubmission.id);
      if (res?.error) {
        setErrorMsg(res.error);
      } else if (res?.revertedStatus === "CHANGES_REQUESTED_TIER2") {
        setSuccessMsg(
          "ยกเลิกการส่งไฟล์แก้ไขเรียบร้อยแล้ว สามารถอัปโหลดไฟล์ใหม่เพื่อส่งให้อาจารย์ประจำวิชาตรวจได้"
        );
      } else {
        setSuccessMsg("ยกเลิกการส่งงานเรียบร้อยแล้ว สถานะกลับเป็นแบบร่าง");
      }
    });
  };

  if (!isUnlocked) {
    return (
      <div className="bg-surface border border-dashed border-hairline rounded-2xl p-8 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="w-12 h-12 rounded-2xl bg-canvas flex items-center justify-center mx-auto mb-3.5 text-ink-muted">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-ink mb-1">กล่องส่งงานยังไม่เปิดให้ส่ง</h3>
        <p className="text-xs sm:text-sm text-rose-600 font-medium mb-2.5">
          {lockReason || "ยังไม่ผ่านเงื่อนไขการส่ง"}
        </p>
        <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
          ระบบจะเปิดกล่องส่งงานให้อัตโนมัติเมื่อถึงกำหนดเวลาหรือผ่านขั้นตอนก่อนหน้าครบถ้วนแล้ว
        </p>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-hairline rounded-2xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <ConfirmDialog
        open={showUnsubmitConfirm}
        title="ยืนยันยกเลิกการส่งงาน"
        description={
          status === "SUBMITTED_TIER2"
            ? "ต้องการดึงไฟล์แก้ไขนี้ออกจากคิวรอตรวจของอาจารย์ประจำวิชาเพื่อนำไฟล์ใหม่มาส่งแทนใช่หรือไม่?"
            : "ต้องการยกเลิกการส่งงานนี้เพื่อนำกลับไปแก้ไขใช่หรือไม่? ระบบจะดึงงานออกจากคิวรอตรวจของอาจารย์ทันที"
        }
        confirmLabel="ยืนยันยกเลิกการส่ง"
        variant="warning"
        loading={isPending}
        onConfirm={confirmUnsubmit}
        onCancel={() => setShowUnsubmitConfirm(false)}
      />

      {/* Box Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-ink">{taskTitle}</h3>
          {!isApproved && (
            <p className="text-xs text-ink-muted mt-0.5">
              อัปโหลดไฟล์ใหม่จะเขียนทับไฟล์เดิมในกล่องนี้โดยอัตโนมัติ
            </p>
          )}
        </div>

        {/* Status Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${badge.colorClass}`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${badge.dotColorClass}`} />
            {badge.label}
          </span>
          {isApproved && isMarkedLate && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              บันทึกว่าส่งล่าช้า
            </span>
          )}
        </div>
      </div>

      {lateBannerText && !isApproved && (
        <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{lateBannerText}</span>
        </div>
      )}

      {requiresSignedConfirm && signedBackupUrl && !isApproved && !isSubmittedWaitingReview && (
        <div className="mt-4 p-4 rounded-xl bg-amber-50/80 border border-amber-300 text-xs text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="font-bold block">
                กรุณาใช้ไฟล์ฉบับที่มีลายเซ็นอาจารย์ที่ปรึกษานำไปแก้ไขต่อ
              </strong>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                เอกสารนี้ผ่านการลงนามจากอาจารย์ที่ปรึกษาแล้ว หากยังไม่ได้เก็บไฟล์ที่มีลายเซ็นไว้ สามารถกดดาวน์โหลดด้านล่างก่อนส่งไฟล์ใหม่กลับให้อาจารย์ประจำวิชาตรวจโดยตรง
              </p>
            </div>
          </div>
          <a
            href={signedBackupUrl}
            download={`TK2_signed_${weekNumber || "doc"}.pdf`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-900 bg-white hover:bg-amber-100 border border-amber-300 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ดาวน์โหลดไฟล์ที่มีลายเซ็นที่ปรึกษา</span>
          </a>
        </div>
      )}

      {/* Latest Submitter and File details */}
      {currentSubmission?.filePath && (
        <div className="my-4 p-4 rounded-xl bg-canvas/70 border border-hairline flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-primary flex items-center justify-center shrink-0 mt-0.5 border border-emerald-200/70">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span
                    title={currentSubmission.fileName || "ไฟล์เอกสารที่ส่ง"}
                    className="block text-sm font-bold text-ink truncate"
                  >
                    {currentSubmission.fileName || "ไฟล์เอกสารที่ส่ง"}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                    title="เปิดดูตัวอย่างเอกสาร"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>ดูตัวอย่าง</span>
                  </button>
                  <a
                    href={currentSubmission.filePath}
                    download={currentSubmission.fileName || "submission-file"}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                    title="ดาวน์โหลดไฟล์ลงเครื่อง"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ดาวน์โหลด</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-ink-muted">
                <span className="flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  ส่งล่าสุดโดย:{" "}
                  <strong className="text-ink-secondary">
                    {currentSubmission.submittedBy?.name || "สมาชิกในกลุ่ม"}
                  </strong>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  วัน–เวลาที่ส่ง:{" "}
                  <strong className="text-ink-secondary">
                    {currentSubmission.submittedAt
                      ? `${new Date(currentSubmission.submittedAt).toLocaleString("th-TH", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })} น.`
                      : "-"}
                  </strong>
                  <span className="text-slate-300" aria-hidden="true">
                    •
                  </span>
                  <span className="font-mono tabular-nums text-ink-secondary">
                    {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB
                  </span>
                </span>
              </div>
            </div>
          </div>

          {canUnsubmit && (
            <div className="flex items-center pt-2.5 border-t border-hairline/70">
              <button
                type="button"
                onClick={handleUnsubmit}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ยกเลิกการส่ง</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Form Error / Success Alerts */}
      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Upload Box */}
      {isApproved ? (
        <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <strong className="font-bold">งานนี้ได้รับการอนุมัติผ่านสมบูรณ์แล้ว</strong>
            <p className="text-emerald-800 mt-0.5">
              ผ่านการตรวจจากอาจารย์ที่ปรึกษาและอาจารย์ประจำวิชาครบถ้วนแล้ว
            </p>
          </div>
        </div>
      ) : isSubmittedWaitingReview ? null : userRole === "STUDENT" ? (
        <form onSubmit={handleSubmit} className="mt-4">
          {file ? (
            (() => {
              const isPdfSelected = file.name.toLowerCase().endsWith(".pdf");
              return (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4 flex items-center justify-between gap-3 animate-crossfade">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border ${
                        isPdfSelected
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      <FileText className="w-4 h-4" />
                      <span className="text-[9px] font-bold uppercase leading-none mt-0.5">
                        {isPdfSelected ? "PDF" : "DOCX"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate">{file.name}</p>
                      <p className="text-xs text-ink-muted mt-0.5">
                        {(file.size / 1024 / 1024).toFixed(2)} MB • พร้อมส่งเข้าคิวตรวจ
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setFile(null)}
                    aria-label="เปลี่ยนหรือล้างไฟล์ที่เลือก"
                    title="เปลี่ยนไฟล์"
                    className="p-2 rounded-xl text-ink-muted hover:text-rose-600 hover:bg-surface border border-transparent hover:border-hairline transition shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })()
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isPending) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 rounded-2xl p-6 text-center transition-all duration-200 relative ${
                isDragging
                  ? "scale-[1.01] border-solid border-primary bg-emerald-50/70 shadow-sm"
                  : "border-dashed border-hairline hover:border-primary bg-surface hover:bg-emerald-50/25"
              }`}
            >
              <input
                type="file"
                accept={pdfOnly ? ".pdf" : ".pdf,.docx"}
                onChange={handleFileChange}
                disabled={isPending}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div
                className={`w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-3 text-primary transition-transform duration-200 ${
                  isDragging ? "-translate-y-1 scale-105" : ""
                }`}
              >
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">
                  ลากไฟล์มาวางที่นี่ หรือ{" "}
                  <span className="text-primary underline">คลิกเพื่อเลือกไฟล์</span>
                </p>
                <p className="text-xs text-ink-muted mt-1">
                  {pdfOnly
                    ? "รองรับเฉพาะไฟล์ .pdf เท่านั้น (ขนาดไม่เกิน 25 MB)"
                    : "รองรับเฉพาะ .pdf และ .docx (ขนาดไม่เกิน 25 MB)"}
                </p>
              </div>
            </div>
          )}

          {requiresSignedConfirm && (
            <label className="mt-3 p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-950 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={signedPreserveConfirmed}
                onChange={(e) => setSignedPreserveConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-primary focus:ring-primary"
              />
              <span className="font-medium leading-relaxed">
                ยืนยันว่าไฟล์ PDF ที่อัปโหลดใหม่ยังคงลายเซ็นอาจารย์ที่ปรึกษาครบถ้วนแล้ว
              </span>
            </label>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4">
            <p className="text-xs text-ink-muted flex items-start gap-1.5 leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-ink-muted" />
              <span>
                {status === "CHANGES_REQUESTED_TIER2"
                  ? "เมื่อส่งไฟล์แก้ไขแล้ว เอกสารจะส่งตรงกลับไปยังอาจารย์ประจำวิชาทันที (ไม่ต้องรอที่ปรึกษาตรวจซ้ำ)"
                  : currentSubmission?.filePath
                  ? "การกดส่งจะเขียนทับไฟล์เดิมในกล่องนี้ และส่งเข้าสู่คิวพิจารณาของอาจารย์"
                  : "เมื่อกดส่ง เอกสารจะถูกส่งให้อาจารย์ที่ปรึกษาพิจารณากลั่นกรองขั้นต้น"}
              </span>
            </p>
            <button
              type="submit"
              disabled={!file || isPending || (requiresSignedConfirm && !signedPreserveConfirmed)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-primary hover:bg-primary-hover active:scale-[0.98] disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed shadow-xs transition-all cursor-pointer shrink-0"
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
      {isPreviewOpen &&
        currentSubmission?.filePath &&
        typeof document !== "undefined" &&
        (() => {
          const isPdf = Boolean(
            currentSubmission.filePath.toLowerCase().split("?")[0].endsWith(".pdf") ||
              currentSubmission.fileName?.toLowerCase().endsWith(".pdf")
          );
          return createPortal(
            <div
              onClick={() => setIsPreviewOpen(false)}
              className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`bg-surface rounded-3xl shadow-2xl w-full max-w-4xl ${
                  isPdf ? "h-[88vh] sm:h-[86vh]" : "max-h-[90vh]"
                } flex flex-col overflow-hidden border border-hairline`}
              >
                <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-hairline bg-surface shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-ink truncate max-w-md">
                        {currentSubmission.fileName || "เอกสารโครงงาน"}
                      </h4>
                      <p className="text-[11px] text-ink-muted">
                        {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB • ตัวอย่างเอกสาร
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <a
                      href={currentSubmission.filePath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                      title="เปิดในแท็บใหม่"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">แท็บใหม่</span>
                    </a>
                    <a
                      href={currentSubmission.filePath}
                      download={currentSubmission.fileName || "file"}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                      title="ดาวน์โหลด"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">ดาวน์โหลด</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(false)}
                      className="p-1.5 text-ink-muted hover:text-ink hover:bg-canvas rounded-lg transition-colors cursor-pointer"
                      title="ปิดหน้าต่าง"
                      aria-label="ปิดหน้าต่าง"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {isPdf ? (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <PdfDocumentViewer
                      key={currentSubmission.filePath}
                      url={currentSubmission.filePath}
                      title={currentSubmission.fileName || "เอกสารโครงงาน"}
                      showBuiltInControls
                    />
                  </div>
                ) : (
                  <div className="flex-1 p-4 bg-canvas overflow-auto flex items-center justify-center min-h-[420px]">
                    <div className="max-w-md w-full bg-surface p-6 rounded-2xl border border-hairline shadow-sm text-center">
                      <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-primary flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                        <FileText className="w-8 h-8" />
                      </div>
                      <h5 className="text-base font-bold text-ink mb-1 break-all">
                        {currentSubmission.fileName || "เอกสาร Word (.docx)"}
                      </h5>
                      <p className="text-xs text-ink-muted mb-4">
                        ไฟล์ประเภท Microsoft Word (.docx) • ขนาด{" "}
                        {(currentSubmission.fileSize / 1024 / 1024).toFixed(2)} MB
                      </p>
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-900 space-y-1.5 mb-5">
                        <p className="font-semibold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>คำแนะนำเกี่ยวกับการดูตัวอย่าง</span>
                        </p>
                        <p className="text-[11px] leading-relaxed text-amber-800">
                          เว็บเบราว์เซอร์ไม่สามารถเปิดอ่านไฟล์ .docx ได้ในตัวเหมือน PDF แนะนำให้นักศึกษาแปลงเอกสารเป็น <strong>PDF (.pdf)</strong> ก่อนส่ง เพื่อให้เปิดอ่านพรีวิวบนเว็บได้ทันทีและจัดหน้ากระดาษตรงตามมาตรฐาน
                        </p>
                      </div>
                      <a
                        href={currentSubmission.filePath}
                        download={currentSubmission.fileName || "document.docx"}
                        className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-primary hover:bg-primary-hover shadow-sm transition-all"
                      >
                        <Download className="w-4 h-4" />
                        <span>ดาวน์โหลดไฟล์เพื่อเปิดใน Word</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>,
            document.body
          );
        })()}
    </div>
  );
}
