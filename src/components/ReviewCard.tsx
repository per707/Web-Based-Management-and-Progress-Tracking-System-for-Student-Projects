"use client";

import { useState, useTransition } from "react";
import { reviewSubmissionAction } from "@/actions/submissionActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";
import { PdfSignerModal } from "@/components/pdf-signer/PdfSignerModal";
import { computeTk2WeekTiming, getTopicDefensePassedAt } from "@/lib/tk2Deadline";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import {
  FileText,
  CheckCircle,
  AlertTriangle,
  UserCheck,
  Clock,
  Send,
  XCircle,
  Eye,
  Download,
  ExternalLink,
  X,
} from "lucide-react";

interface ReviewCardProps {
  submission: any;
  currentTier: 1 | 2;
  signerName?: string;
  serverNowMs?: number;
}

export function ReviewCard({
  submission,
  currentTier,
  signerName = "อาจารย์ผู้ตรวจ",
  serverNowMs,
}: ReviewCardProps) {
  const [action, setAction] = useState<"APPROVE" | "REQUEST_CHANGES">("APPROVE");
  const [comment, setComment] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isSignerOpen, setIsSignerOpen] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();

  const isTk2 = submission.task?.code === "TK2" && Number(submission.weekNumber) > 0;
  const isPdfFile = Boolean(
    submission.filePath?.toLowerCase().split("?")[0].endsWith(".pdf") ||
      submission.fileName?.toLowerCase().endsWith(".pdf")
  );
  const tk2Timing = isTk2
    ? computeTk2WeekTiming({
        weekNumber: submission.weekNumber,
        schedules: submission.group?.track?.weeklySchedules || [],
        passedAt: getTopicDefensePassedAt(submission.group?.topicDefense),
        submission,
        nowMs: serverNowMs,
      })
    : null;

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (action === "REQUEST_CHANGES" && !comment.trim()) {
      setErrorMsg("กรุณาระบุข้อเสนอแนะหรือจุดที่ต้องปรับปรุงแก้ไขสำหรับการสั่งแก้ไข");
      return;
    }

    if (isTk2 && action === "APPROVE") {
      if (!isPdfFile || !submission.filePath) {
        setErrorMsg("แบบ ทค.2 ต้องเป็นไฟล์ .pdf เพื่อประทับลายเซ็น กรุณาส่งกลับแก้ไขให้นักศึกษาอัปโหลดไฟล์ .pdf");
        return;
      }
      setIsSignerOpen(true);
      return;
    }

    setShowConfirm(true);
  };

  const confirmReview = () => {
    setShowConfirm(false);
    setErrorMsg(null);

    startTransition(async () => {
      const res = await reviewSubmissionAction({
        submissionId: submission.id,
        action,
        comment,
      });

      if (res?.error) {
        setErrorMsg(res.error);
      }
    });
  };

  const targetTitle = `${submission.task?.title || "เอกสาร"}${
    submission.weekNumber ? ` (สัปดาห์ที่ ${submission.weekNumber})` : ""
  }`;
  const groupCode = submission.group?.projectCode || "-";

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
      <ConfirmDialog
        open={showConfirm}
        title={
          action === "APPROVE"
            ? currentTier === 1
              ? "ยืนยันเห็นชอบและส่งต่อเอกสาร"
              : "ยืนยันอนุมัติเอกสารผ่านสมบูรณ์"
            : "ยืนยันส่งคืนเอกสารเพื่อปรับปรุงแก้ไข"
        }
        description={
          action === "APPROVE"
            ? currentTier === 1
              ? `ต้องการยืนยันเห็นชอบ "${targetTitle}" ของกลุ่ม ${groupCode} เพื่อส่งต่อให้อาจารย์ประจำวิชาพิจารณาอนุมัติใช่หรือไม่?`
              : `ต้องการอนุมัติผ่านสมบูรณ์ให้ "${targetTitle}" ของกลุ่ม ${groupCode} เพื่อปลดล็อกขั้นตอนถัดไปใช่หรือไม่?`
            : `ต้องการส่งคืน "${targetTitle}" ของกลุ่ม ${groupCode} ให้นักศึกษาปรับปรุงแก้ไขตามข้อเสนอแนะใช่หรือไม่?`
        }
        confirmLabel={
          action === "APPROVE"
            ? currentTier === 1
              ? "ยืนยันเห็นชอบและส่งต่อ"
              : "ยืนยันอนุมัติผ่านสมบูรณ์"
            : "ยืนยันส่งคืนแก้ไข"
        }
        variant={action === "APPROVE" ? "primary" : "danger"}
        loading={isPending}
        onConfirm={confirmReview}
        onCancel={() => setShowConfirm(false)}
      />
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
            {submission.group?.projectCode}
          </span>
          <h3 className="text-base font-bold text-slate-800 mt-1">
            {submission.task?.title}{" "}
            {submission.weekNumber ? `(สัปดาห์ที่ ${submission.weekNumber})` : ""}
          </h3>
          <p className="text-xs text-slate-500">{submission.group?.titleTh}</p>
        </div>

        <div className="text-right flex flex-col items-end gap-1.5">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            {currentTier === 1 ? "รออาจารย์ที่ปรึกษาพิจารณา" : "รออาจารย์ประจำวิชาอนุมัติ"}
          </span>
          {tk2Timing?.effectiveDeadlineMs && (
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                tk2Timing.isSubmittedLate
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {tk2Timing.isSubmittedLate
                ? `ส่งช้ากว่ากำหนด ${tk2Timing.lateDays} วัน`
                : "ส่งตรงตามกำหนด"}
            </span>
          )}
        </div>
      </div>

      {/* File & Submitter Info */}
      <div className="my-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-bold text-slate-800 break-all select-all block">
                {submission.fileName || "เอกสารที่นักศึกษาส่ง"}
              </span>
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ผู้กดส่ง: <strong>{submission.submittedBy?.name || "นักศึกษา"}</strong>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  เมื่อ: {new Date(submission.submittedAt).toLocaleString("th-TH")}
                </span>
                {submission.fileSize ? (
                  <span className="text-xs text-slate-500 font-medium">
                    ({(submission.fileSize / 1024 / 1024).toFixed(2)} MB)
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Action Buttons: Preview & Download */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
            {isTk2 &&
              currentTier === 2 &&
              submission.signedBackupUrl &&
              submission.signedBackupUrl !== submission.filePath && (
                <a
                  href={submission.signedBackupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                  title="เปิดไฟล์ฉบับที่มีลายเซ็นอาจารย์ที่ปรึกษาสำรองไว้"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>ดูไฟล์ลายเซ็นที่ปรึกษาเดิม</span>
                </a>
              )}
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors shadow-2xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
              title="เปิดดูตัวอย่างเอกสาร"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>ดูตัวอย่าง</span>
            </button>
            <a
              href={submission.filePath}
              download={submission.fileName || "submission-file"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-1"
              title="ดาวน์โหลดไฟล์ลงเครื่อง"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ดาวน์โหลด</span>
            </a>
          </div>
        </div>
      </div>

      {/* Review Form */}
      <form onSubmit={handleReview} className="space-y-4 pt-2">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">
            ผลการพิจารณาตรวจงาน:
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setAction("APPROVE");
                setErrorMsg(null);
              }}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 ${action === "APPROVE"
                  ? "bg-emerald-50 border-emerald-500 text-emerald-800 ring-2 ring-emerald-500/20 shadow-xs"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
            >
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              <span>
                {isTk2
                  ? currentTier === 1
                    ? "ลงนามเห็นชอบ (ส่งต่ออาจารย์ประจำวิชา)"
                    : "ลงนามอนุมัติ ทค.2"
                  : currentTier === 1
                  ? "เห็นชอบ (ส่งให้อาจารย์ประจำวิชาอนุมัติ)"
                  : "อนุมัติผลสมบูรณ์ (อนุมัติผ่านบท)"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAction("REQUEST_CHANGES");
                setErrorMsg(null);
              }}
              className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1 ${action === "REQUEST_CHANGES"
                  ? "bg-rose-50 border-rose-500 text-rose-800 ring-2 ring-rose-500/20 shadow-xs"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
            >
              <XCircle className="w-4 h-4 text-rose-600" />
              <span>ส่งกลับให้ปรับปรุงแก้ไข (ส่งคืนนักศึกษา)</span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1.5">
            {action === "APPROVE" ? (
              <span className="flex items-center gap-1.5 text-slate-700">
                <span>คำแนะนำเพิ่มเติมสำหรับนักศึกษา</span>
                <span className="text-slate-500 font-normal text-xs">(ไม่บังคับ สามารถเว้นว่างได้):</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-rose-700">
                <span>จุดที่ต้องปรับปรุงแก้ไข</span>
                <span className="text-rose-600 font-bold text-xs">*จำเป็นต้องระบุ:</span>
              </span>
            )}
          </label>
          {action === "REQUEST_CHANGES" && (
            <div className="mb-2">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                ข้อเสนอแนะด่วน (คลิกเพื่อใส่ข้อความ):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "จัดรูปแบบสารบัญและระยะขอบกระดาษตามคู่มือ",
                  "เพิ่มเอกสารอ้างอิงและบรรณานุกรมตามมาตรฐาน",
                  "ปรับเขียนบทที่มาและความสำคัญให้ตรงวัตถุประสงค์",
                  "ระบุขอบเขตระบบและวิธีการทดสอบให้ชัดเจนยิ่งขึ้น",
                  "แก้ไขคำผิดและหลักไวยากรณ์ในเนื้อหา",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setComment((prev) => {
                        const next = prev ? `${prev}\n• ${preset}` : `• ${preset}`;
                        return next.slice(0, MAX_COMMENT_LENGTH);
                      });
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            value={comment}
            maxLength={MAX_COMMENT_LENGTH}
            onChange={(e) => {
              setComment(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            rows={3}
            placeholder={
              action === "APPROVE"
                ? "ระบุคำชมหรือข้อแนะนำสำหรับบทถัดไป (เว้นว่างได้ ระบบจะบันทึก 'ผ่านการอนุมัติตามเกณฑ์มาตรฐาน' ให้อัตโนมัติ)..."
                : "ระบุข้อแนะนำและจุดที่ต้องปรับปรุงแก้ไขอย่างชัดเจน เพื่อให้นักศึกษานำไปแก้ไขในเล่มรายงาน..."
            }
            className={`w-full text-xs p-3 rounded-xl border focus:outline-none focus-visible:ring-2 transition ${action === "APPROVE"
                ? "border-slate-200 focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500"
                : "border-rose-300 focus-visible:ring-rose-500/30 focus-visible:border-rose-500 bg-rose-50/20"
              }`}
          />
          <div className="flex items-center justify-between gap-2 mt-1">
            {action === "APPROVE" && !comment.trim() ? (
              <p className="text-xs text-slate-500 italic">
                หากไม่พิมพ์ข้อความ ระบบจะบันทึกข้อความมาตรฐาน &quot;ผ่านการอนุมัติตามเกณฑ์มาตรฐาน&quot; ให้อัตโนมัติ
              </p>
            ) : (
              <span />
            )}
            <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
              {comment.length}/{MAX_COMMENT_LENGTH.toLocaleString("th-TH")} ตัวอักษร
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] ${action === "APPROVE"
                ? "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-600"
                : "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600"
              }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isPending
                ? "กำลังบันทึกผล..."
                : isTk2 && action === "APPROVE"
                ? "เปิดหน้าประทับลายเซ็น PDF"
                : "ยืนยันผลการตรวจ"}
            </span>
          </button>
        </div>
      </form>

      {isTk2 && isSignerOpen && submission.filePath && (
        <PdfSignerModal
          open={isSignerOpen}
          onClose={() => setIsSignerOpen(false)}
          groupId={submission.group?.id || ""}
          groupCode={submission.group?.projectCode}
          projectTitle={submission.group?.titleTh}
          documentTitle={`${submission.task?.title || "แบบ ทค.2"} สัปดาห์ที่ ${submission.weekNumber}`}
          pdfUrl={submission.filePath}
          stage={currentTier === 1 ? "TK2_ADVISOR_SIGN" : "TK2_INSTRUCTOR_SIGN"}
          signerName={signerName}
          defaultComment={comment.trim() || (currentTier === 1 ? "เห็นชอบตามเสนอ" : "อนุมัติตามเสนอ")}
          endpoint="/api/tk2/sign"
          submissionId={submission.id}
          showLateToggle={currentTier === 2}
          defaultIsLate={Boolean(tk2Timing?.isSubmittedLate)}
          lateHintText={
            tk2Timing?.effectiveDeadlineMs
              ? tk2Timing.isSubmittedLate
                ? `ระบบตรวจพบว่ากลุ่มนี้ส่งช้ากว่ากำหนด ${tk2Timing.lateDays} วัน (สามารถติ๊กออกได้หากต้องการอนุโลม)`
                : "กลุ่มนี้ส่งภายในเวลาที่กำหนด (สามารถติ๊กเลือกเพิ่มได้หากต้องการบันทึกเป็นส่งล่าช้า)"
              : undefined
          }
        />
      )}

      {/* Preview Modal for Reviewers */}
      {isPreviewOpen &&
        submission?.filePath &&
        (() => {
          const isPdf = Boolean(
            submission.filePath.toLowerCase().split("?")[0].endsWith(".pdf") ||
              submission.fileName?.toLowerCase().endsWith(".pdf")
          );
          return (
            <div
              onClick={() => setIsPreviewOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`bg-surface rounded-3xl shadow-2xl w-full max-w-4xl ${
                  isPdf ? "h-[88vh] sm:h-[86vh]" : "max-h-[90vh]"
                } flex flex-col overflow-hidden border border-hairline`}
              >
                {/* Modal Header */}
                <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-hairline bg-surface shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-ink truncate max-w-md">
                        {submission.fileName || "เอกสารโครงงาน"}
                      </h4>
                      <p className="text-[11px] text-ink-muted truncate">
                        กลุ่ม {submission.group?.projectCode || ""} •{" "}
                        {submission.task?.title || "เอกสาร"}
                        {submission.fileSize
                          ? ` • ${(submission.fileSize / 1024 / 1024).toFixed(2)} MB`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <a
                      href={submission.filePath}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition-colors"
                      title="เปิดในแท็บใหม่"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">แท็บใหม่</span>
                    </a>
                    <a
                      href={submission.filePath}
                      download={submission.fileName || "file"}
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

                {/* Modal Body */}
                {isPdf ? (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <PdfDocumentViewer
                      key={submission.filePath}
                      url={submission.filePath}
                      title={submission.fileName || "เอกสารโครงงาน"}
                      showBuiltInControls
                    />
                  </div>
                ) : (
                  <div className="flex-1 p-4 bg-slate-100 overflow-auto flex items-center justify-center min-h-[420px]">
                    <div className="max-w-md w-full bg-white p-6 rounded-2xl border border-slate-200 shadow-sm text-center">
                      <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4 border border-blue-100">
                        <FileText className="w-8 h-8" />
                      </div>
                      <h5 className="text-base font-bold text-slate-800 mb-1 break-all">
                        {submission.fileName || "เอกสาร Word (.docx)"}
                      </h5>
                      <p className="text-xs text-slate-500 mb-4">
                        ไฟล์ประเภท Microsoft Word (.docx)
                        {submission.fileSize
                          ? ` • ขนาด ${(submission.fileSize / 1024 / 1024).toFixed(2)} MB`
                          : ""}
                      </p>
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-left text-xs text-amber-800 space-y-1.5 mb-5">
                        <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          คำแนะนำสำหรับการตรวจเอกสาร Word:
                        </p>
                        <p className="text-[11px] leading-relaxed text-amber-800">
                          เว็บเบราว์เซอร์ไม่สามารถแสดงผลไฟล์ .docx แบบอินไลน์ได้ กรุณาดาวน์โหลดไฟล์เพื่อเปิดตรวจในโปรแกรม Microsoft Word หรือแนะนำให้นักศึกษาแปลงไฟล์เป็น PDF (.pdf) ก่อนส่งในครั้งถัดไป
                        </p>
                      </div>
                      <a
                        href={submission.filePath}
                        download={submission.fileName || "document.docx"}
                        className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all"
                      >
                        <Download className="w-4 h-4" />
                        <span>ดาวน์โหลดไฟล์เพื่อเปิดใน Word</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
    </div>
  );
}

