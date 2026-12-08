"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  reviewAssignmentSubmissionAction,
  submitAssignmentAction,
} from "@/actions/assignmentActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ExpandableText } from "@/components/ExpandableText";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";
import { getProgramLevelLabel } from "@/lib/permissions";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import {
  ArrowLeft,
  Calendar,
  FileText,
  Image as ImageIcon,
  Link2,
  Eye,
  Download,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertTriangle,
  UploadCloud,
  Send,
  X,
  Users,
  Lock,
} from "lucide-react";

const THAI_DATE_TIME_FMT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "medium",
  timeStyle: "short",
});

function getStatusDisplay(status?: string | null) {
  switch (status) {
    case "APPROVED":
      return {
        label: "ผ่าน",
        badgeClass: "bg-status-success-bg text-status-success-fg",
      };
    case "SUBMITTED":
      return {
        label: "รอตรวจ",
        badgeClass: "bg-status-info-bg text-status-info-fg",
      };
    case "CHANGES_REQUESTED":
      return {
        label: "แก้ไข",
        badgeClass: "bg-status-danger-bg text-status-danger-fg",
      };
    default:
      return {
        label: "ยังไม่ส่ง",
        badgeClass: "bg-status-warning-bg text-status-warning-fg",
      };
  }
}

interface SlotDef {
  id: string;
  sequence: number;
  label: string;
  inputType: string;
  isRequired: boolean;
}

interface SlotItemData {
  id: string;
  slotId: string;
  filePath: string | null;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  linkUrl: string | null;
}

interface GroupRow {
  groupId: string;
  projectCode: string | null;
  titleTh: string;
  memberNames: string[];
  submission: {
    id: string;
    status: string;
    submittedAt: string | Date;
    submittedByName: string | null;
    reviewedAt: string | Date | null;
    reviewedByName: string | null;
    reviewComment: string | null;
    items: SlotItemData[];
  } | null;
}

interface AssignmentDetailClientProps {
  userRole: string;
  isAdmin: boolean;
  isDefensePassed: boolean;
  studentGroupId?: string | null;
  assignment: {
    id: string;
    title: string;
    description: string | null;
    dueDate: string | Date | null;
    trackLevel: string;
    trackMajorName: string;
    slots: SlotDef[];
  };
  mySubmission?: GroupRow["submission"];
  groupRows?: GroupRow[];
}

export function AssignmentDetailClient({
  userRole,
  isAdmin,
  isDefensePassed,
  studentGroupId,
  assignment,
  mySubmission = null,
  groupRows = [],
}: AssignmentDetailClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Preview state for PDF or Image
  const [previewTarget, setPreviewTarget] = useState<{
    kind: "PDF" | "IMAGE";
    url: string;
    title: string;
  } | null>(null);

  // Student form state
  const existingItemMap = new Map(
    (mySubmission?.items || []).map((item) => [item.slotId, item])
  );
  const [selectedFiles, setSelectedFiles] = useState<Record<string, File | null>>({});
  const [clearedSlots, setClearedSlots] = useState<Record<string, boolean>>({});
  const [linkValues, setLinkValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const slot of assignment.slots) {
      if (slot.inputType === "LINK") {
        init[slot.id] = existingItemMap.get(slot.id)?.linkUrl || "";
      }
    }
    return init;
  });
  const [studentError, setStudentError] = useState<string | null>(null);
  const [studentSuccess, setStudentSuccess] = useState<string | null>(null);

  // Instructor filter & review state
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "NOT_SUBMITTED"
  >("ALL");
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [reviewErrorBySub, setReviewErrorBySub] = useState<Record<string, string | null>>({});
  const [confirmReview, setConfirmReview] = useState<{
    submissionId: string;
    groupCode: string;
    action: "APPROVE" | "REQUEST_CHANGES";
    comment: string;
  } | null>(null);

  const canReview = userRole === "INSTRUCTOR";

  if (userRole === "STUDENT" && !isDefensePassed) {
    return (
      <div className="bg-surface border border-dashed border-hairline rounded-3xl p-8 text-center max-w-xl mx-auto my-8 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-canvas flex items-center justify-center mx-auto text-ink-muted">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-ink">ยังไม่เปิดให้ส่งงานสอบย่อย</h2>
        <p className="text-xs text-rose-600 font-medium">
          ต้องผ่านการสอบนำเสนอหัวข้อและได้รับอนุมัติ ทค.1 สมบูรณ์ก่อน จึงจะส่งงานสอบย่อยได้
        </p>
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-primary text-white hover:bg-primary-hover transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับหน้ารายการสอบย่อย</span>
        </Link>
      </div>
    );
  }

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentGroupId) return;
    setStudentError(null);
    setStudentSuccess(null);

    const fd = new FormData();
    fd.append("assignmentId", assignment.id);
    fd.append("groupId", studentGroupId);

    for (const slot of assignment.slots) {
      if (slot.inputType === "LINK") {
        fd.append(`link_${slot.id}`, (linkValues[slot.id] || "").trim());
      } else {
        const picked = selectedFiles[slot.id];
        if (picked) {
          fd.append(`file_${slot.id}`, picked);
        }
        if (clearedSlots[slot.id]) {
          fd.append(`clear_${slot.id}`, "1");
        }
      }
    }

    startTransition(async () => {
      const res = await submitAssignmentAction(fd);
      if (res?.error) {
        setStudentError(res.error);
        return;
      }
      setStudentSuccess("ส่งงานสอบย่อยเรียบร้อยแล้ว และนำเข้าสู่คิวรอตรวจของอาจารย์ประจำวิชา");
      setSelectedFiles({});
      setClearedSlots({});
      router.refresh();
    });
  };

  const triggerReview = (
    subId: string,
    groupCode: string,
    action: "APPROVE" | "REQUEST_CHANGES"
  ) => {
    const comment = (reviewComments[subId] || "").trim();
    setReviewErrorBySub((prev) => ({ ...prev, [subId]: null }));

    if (action === "REQUEST_CHANGES" && !comment) {
      setReviewErrorBySub((prev) => ({
        ...prev,
        [subId]: "กรุณาระบุสิ่งที่ต้องแก้ไขก่อนส่งกลับให้นักศึกษา",
      }));
      return;
    }

    setConfirmReview({
      submissionId: subId,
      groupCode,
      action,
      comment,
    });
  };

  const executeConfirmReview = () => {
    if (!confirmReview) return;
    const payload = confirmReview;
    setConfirmReview(null);

    startTransition(async () => {
      const res = await reviewAssignmentSubmissionAction({
        submissionId: payload.submissionId,
        action: payload.action,
        comment: payload.comment,
      });
      if (res?.error) {
        setReviewErrorBySub((prev) => ({
          ...prev,
          [payload.submissionId]: res.error || "เกิดข้อผิดพลาดในการบันทึกผล",
        }));
        return;
      }
      router.refresh();
    });
  };

  const renderSlotItemViewer = (slot: SlotDef, item?: SlotItemData) => {
    if (!item) {
      return <span className="text-xs text-ink-muted">ยังไม่ได้ส่งในช่องนี้</span>;
    }

    if (slot.inputType === "LINK" && item.linkUrl) {
      return (
        <a
          href={item.linkUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline break-all"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>{item.linkUrl}</span>
        </a>
      );
    }

    if (item.filePath) {
      const isPdf = slot.inputType === "PDF";
      return (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-canvas border border-hairline">
          <div className="flex items-center gap-2 min-w-0">
            {isPdf ? (
              <FileText className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <span className="text-xs font-semibold text-ink truncate">
              {item.fileName || "ไฟล์ที่แนบ"}
            </span>
            {item.fileSize ? (
              <span className="text-[11px] text-ink-muted shrink-0">
                ({(item.fileSize / 1024 / 1024).toFixed(2)} MB)
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPreviewTarget({
                  kind: isPdf ? "PDF" : "IMAGE",
                  url: item.filePath!,
                  title: item.fileName || slot.label,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              <span>ดูตัวอย่าง</span>
            </button>
            <a
              href={`${item.filePath}?download=1`}
              download={item.fileName || "file"}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline"
            >
              <Download className="w-3 h-3" />
              <span>ดาวน์โหลด</span>
            </a>
          </div>
        </div>
      );
    }

    return <span className="text-xs text-ink-muted">ไม่มีข้อมูล</span>;
  };

  const myStatusBadge = getStatusDisplay(mySubmission?.status);
  const isMyApproved = mySubmission?.status === "APPROVED";

  const filteredGroupRows = groupRows.filter((g) => {
    const st = g.submission?.status || "NOT_SUBMITTED";
    if (statusFilter === "ALL") return true;
    return st === statusFilter;
  });

  const countByStatus = {
    ALL: groupRows.length,
    SUBMITTED: groupRows.filter((g) => g.submission?.status === "SUBMITTED").length,
    CHANGES_REQUESTED: groupRows.filter((g) => g.submission?.status === "CHANGES_REQUESTED").length,
    APPROVED: groupRows.filter((g) => g.submission?.status === "APPROVED").length,
    NOT_SUBMITTED: groupRows.filter((g) => !g.submission).length,
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmReview)}
        title={
          confirmReview?.action === "APPROVE"
            ? "ยืนยันตรวจผ่านงานสอบย่อย"
            : "ยืนยันส่งกลับแก้ไขงานสอบย่อย"
        }
        description={
          confirmReview?.action === "APPROVE"
            ? `ต้องการยืนยันให้กลุ่ม ${confirmReview.groupCode} ผ่านหัวข้อ "${assignment.title}" ใช่หรือไม่?`
            : `ต้องการส่งกลับกลุ่ม ${confirmReview?.groupCode} เพื่อแก้ไขตามความเห็นที่ระบุใช่หรือไม่?`
        }
        confirmLabel={
          confirmReview?.action === "APPROVE" ? "ยืนยันผ่าน" : "ยืนยันส่งกลับแก้ไข"
        }
        variant={confirmReview?.action === "APPROVE" ? "primary" : "danger"}
        loading={isPending}
        onConfirm={executeConfirmReview}
        onCancel={() => setConfirmReview(null)}
      />

      {/* Top Header */}
      <div className="space-y-2">
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับหน้ารายการสอบย่อย</span>
        </Link>

        <div className="bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {getProgramLevelLabel(assignment.trackLevel)} • {assignment.trackMajorName}
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
                {assignment.title}
              </h1>
            </div>

            {userRole === "STUDENT" && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${myStatusBadge.badgeClass}`}
              >
                {myStatusBadge.label}
              </span>
            )}
          </div>

          {assignment.description && (
            <ExpandableText
              text={assignment.description}
              modalTitle={`รายละเอียด: ${assignment.title}`}
              previewChars={220}
              maxLines={3}
              className="text-xs sm:text-sm text-ink-secondary leading-relaxed"
            />
          )}

          {assignment.dueDate && (
            <div className="flex items-center gap-1.5 text-xs text-ink-muted pt-1">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>กำหนดส่ง: {THAI_DATE_TIME_FMT.format(new Date(assignment.dueDate))} น.</span>
            </div>
          )}
        </div>
      </div>

      {/* STUDENT VIEW */}
      {userRole === "STUDENT" && (
        <div className="space-y-5">
          {mySubmission?.status === "SUBMITTED" && (
            <div className="p-3.5 rounded-2xl bg-status-info-bg/70 border border-blue-200 text-xs text-status-info-fg flex items-start gap-2.5">
              <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                งานนี้อยู่ในคิวรออาจารย์ประจำวิชาตรวจ สามารถแก้ไขไฟล์หรือลิงก์แล้วกดส่งซ้ำเพื่ออัปเดตก่อนอาจารย์ตรวจได้
              </span>
            </div>
          )}

          {mySubmission?.status === "CHANGES_REQUESTED" && mySubmission.reviewComment && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>อาจารย์ประจำวิชาแจ้งให้ปรับปรุงแก้ไข</span>
              </div>
              <div className="pl-5.5">
                <ExpandableText
                  text={mySubmission.reviewComment}
                  modalTitle="ข้อเสนอแนะจากอาจารย์ประจำวิชา"
                  previewChars={160}
                  maxLines={3}
                  className="text-xs text-rose-900 leading-relaxed"
                />
              </div>
            </div>
          )}

          {isMyApproved && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0 flex-1">
                <strong className="font-bold block">ผ่านการตรวจสอบย่อยเรียบร้อยแล้ว</strong>
                {mySubmission?.reviewComment && (
                  <ExpandableText
                    text={mySubmission.reviewComment}
                    modalTitle="ความเห็นการตรวจสอบย่อย"
                    previewChars={160}
                    maxLines={3}
                    className="text-xs text-emerald-800 leading-relaxed"
                  />
                )}
              </div>
            </div>
          )}

          <form
            onSubmit={handleStudentSubmit}
            className="bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5"
          >
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <h2 className="text-base font-bold text-ink">ช่องส่งงานของกลุ่ม</h2>
              {mySubmission?.submittedAt && (
                <span className="text-[11px] text-ink-muted flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    ส่งล่าสุด: {THAI_DATE_TIME_FMT.format(new Date(mySubmission.submittedAt))} น.
                  </span>
                </span>
              )}
            </div>

            <div className="space-y-4">
              {assignment.slots.map((slot, idx) => {
                const prevItem = existingItemMap.get(slot.id);
                const picked = selectedFiles[slot.id] || null;
                const isCleared = Boolean(clearedSlots[slot.id]);

                return (
                  <div
                    key={slot.id}
                    className="p-4 rounded-2xl border border-hairline bg-canvas/40 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-bold text-ink flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-primary-container text-primary-on-container text-xs flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span>{slot.label}</span>
                        {slot.isRequired && (
                          <span className="text-[11px] font-semibold text-rose-600">*จำเป็น</span>
                        )}
                      </label>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-surface border border-hairline text-ink-secondary">
                        {slot.inputType === "PDF"
                          ? "ไฟล์ PDF"
                          : slot.inputType === "IMAGE"
                          ? "ไฟล์รูปภาพ"
                          : "ลิงก์ URL"}
                      </span>
                    </div>

                    {isMyApproved ? (
                      renderSlotItemViewer(slot, prevItem)
                    ) : slot.inputType === "LINK" ? (
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Link2 className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="url"
                            value={linkValues[slot.id] ?? ""}
                            onChange={(e) =>
                              setLinkValues((prev) => ({
                                ...prev,
                                [slot.id]: e.target.value,
                              }))
                            }
                            placeholder="https://drive.google.com/..."
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-hairline bg-surface text-xs"
                          />
                        </div>
                        <p className="text-[11px] text-ink-muted">
                          หากส่งผ่าน Google Drive กรุณาตั้งค่าการแชร์เป็น &quot;ทุกคนที่มีลิงก์สามารถดูได้&quot; เพื่อให้อาจารย์เปิดตรวจได้ทันที
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {!isCleared && prevItem?.filePath && !picked && (
                          <div className="space-y-1.5">
                            {renderSlotItemViewer(slot, prevItem)}
                            {!slot.isRequired && (
                              <button
                                type="button"
                                onClick={() =>
                                  setClearedSlots((prev) => ({ ...prev, [slot.id]: true }))
                                }
                                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                ล้างไฟล์ช่องนี้ออก
                              </button>
                            )}
                          </div>
                        )}

                        {picked ? (
                          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-emerald-900 truncate">
                              ไฟล์ใหม่: {picked.name} ({(picked.size / 1024 / 1024).toFixed(2)} MB)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedFiles((prev) => ({ ...prev, [slot.id]: null }))
                              }
                              className="p-1 text-emerald-800 hover:text-rose-600 cursor-pointer"
                              aria-label="ยกเลิกไฟล์ที่เลือก"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-hairline hover:border-primary bg-surface hover:bg-emerald-50/30 transition cursor-pointer text-xs text-ink-secondary">
                            <UploadCloud className="w-4 h-4 text-primary shrink-0" />
                            <span>
                              {prevItem?.filePath && !isCleared
                                ? "คลิกเพื่อเลือกไฟล์ใหม่มาแทนที่ไฟล์เดิม"
                                : slot.inputType === "PDF"
                                ? "คลิกเพื่อเลือกไฟล์ PDF (ไม่เกิน 25 MB)"
                                : "คลิกเพื่อเลือกไฟล์รูปภาพ PNG / JPG / WebP (ไม่เกิน 25 MB)"}
                            </span>
                            <input
                              type="file"
                              accept={
                                slot.inputType === "PDF"
                                  ? ".pdf"
                                  : ".png,.jpg,.jpeg,.webp"
                              }
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                setSelectedFiles((prev) => ({ ...prev, [slot.id]: f }));
                                if (f) {
                                  setClearedSlots((prev) => ({ ...prev, [slot.id]: false }));
                                }
                              }}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {studentError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{studentError}</span>
              </div>
            )}
            {studentSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{studentSuccess}</span>
              </div>
            )}

            {!isMyApproved && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-primary hover:bg-primary-hover shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isPending
                      ? "กำลังส่งงาน..."
                      : mySubmission
                      ? "ส่งงานใหม่อีกครั้ง"
                      : "ส่งงานสอบย่อย"}
                  </span>
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* INSTRUCTOR / ADMIN VIEW */}
      {(userRole === "INSTRUCTOR" || isAdmin) && (
        <div className="space-y-4">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap gap-1.5 bg-surface border border-hairline p-2 rounded-2xl">
            {(
              [
                { key: "ALL", label: `ทั้งหมด (${countByStatus.ALL})` },
                { key: "SUBMITTED", label: `รอตรวจ (${countByStatus.SUBMITTED})` },
                { key: "CHANGES_REQUESTED", label: `แก้ไข (${countByStatus.CHANGES_REQUESTED})` },
                { key: "APPROVED", label: `ผ่าน (${countByStatus.APPROVED})` },
                { key: "NOT_SUBMITTED", label: `ยังไม่ส่ง (${countByStatus.NOT_SUBMITTED})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-primary text-white shadow-2xs"
                    : "text-ink-secondary hover:bg-surface-tonal"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredGroupRows.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-3xl p-10 text-center text-xs text-ink-muted">
              ไม่มีกลุ่มโครงงานในสถานะที่เลือก
            </div>
          ) : (
            <div className="space-y-4">
              {filteredGroupRows.map((g) => {
                const sub = g.submission;
                const badge = getStatusDisplay(sub?.status);
                const itemMap = new Map(
                  (sub?.items || []).map((it) => [it.slotId, it])
                );
                const subErr = sub ? reviewErrorBySub[sub.id] : null;

                return (
                  <div
                    key={g.groupId}
                    className="bg-surface border border-hairline rounded-3xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-canvas text-ink">
                            {g.projectCode || "กลุ่มโครงงาน"}
                          </span>
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${badge.badgeClass}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-ink mt-1.5">{g.titleTh}</h3>
                        <p className="text-xs text-ink-muted flex items-center gap-1 mt-0.5">
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          <span>สมาชิก: {g.memberNames.join(", ") || "-"}</span>
                        </p>
                      </div>

                      {sub?.submittedAt && (
                        <span className="text-[11px] text-ink-muted shrink-0">
                          ส่งเมื่อ {THAI_DATE_TIME_FMT.format(new Date(sub.submittedAt))} น.
                          {sub.submittedByName ? ` โดย ${sub.submittedByName}` : ""}
                        </span>
                      )}
                    </div>

                    {/* Submitted Items per Slot */}
                    {sub ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {assignment.slots.map((slot) => (
                          <div
                            key={slot.id}
                            className="p-3 rounded-2xl bg-canvas/40 border border-hairline space-y-1.5"
                          >
                            <div className="text-xs font-bold text-ink">{slot.label}</div>
                            {renderSlotItemViewer(slot, itemMap.get(slot.id))}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">กลุ่มนี้ยังไม่ได้ส่งงานในหัวข้อนี้</p>
                    )}

                    {sub?.reviewComment && sub.status !== "SUBMITTED" && (
                      <div className="p-3 rounded-2xl bg-canvas text-xs text-ink-secondary space-y-1">
                        <strong className="block text-ink">ความเห็นผู้ตรวจล่าสุด:</strong>
                        <ExpandableText
                          text={sub.reviewComment}
                          modalTitle={`ความเห็นผู้ตรวจ — ${g.projectCode || g.titleTh}`}
                          previewChars={160}
                          maxLines={3}
                          className="text-xs text-ink-secondary leading-relaxed"
                        />
                      </div>
                    )}

                    {/* Review Controls for Instructor when SUBMITTED */}
                    {canReview && sub?.status === "SUBMITTED" && (
                      <div className="pt-3 border-t border-hairline space-y-2.5">
                        <div className="space-y-1">
                          <textarea
                            rows={2}
                            maxLength={MAX_COMMENT_LENGTH}
                            value={reviewComments[sub.id] ?? ""}
                            onChange={(e) =>
                              setReviewComments((prev) => ({
                                ...prev,
                                [sub.id]: e.target.value,
                              }))
                            }
                            placeholder="ข้อเสนอแนะเพิ่มเติม (จำเป็นต้องระบุหากส่งกลับแก้ไข)..."
                            className="w-full p-2.5 rounded-xl border border-hairline bg-surface text-xs"
                          />
                          <div className="text-right text-[11px] text-ink-muted tabular-nums">
                            {(reviewComments[sub.id] ?? "").length}/{MAX_COMMENT_LENGTH.toLocaleString("th-TH")} ตัวอักษร
                          </div>
                        </div>

                        {subErr && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>{subErr}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              triggerReview(
                                sub.id,
                                g.projectCode || g.titleTh,
                                "REQUEST_CHANGES"
                              )
                            }
                            className="px-4 py-2 rounded-full text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                          >
                            ส่งกลับแก้ไข
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              triggerReview(
                                sub.id,
                                g.projectCode || g.titleTh,
                                "APPROVE"
                              )
                            }
                            className="px-5 py-2 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover shadow-xs transition cursor-pointer"
                          >
                            ตรวจผ่าน
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Preview Modal (PDF or Image) */}
      {previewTarget && (
        <div
          onClick={() => setPreviewTarget(null)}
          className="fixed inset-0 z-[70] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`bg-surface rounded-3xl shadow-2xl w-full max-w-4xl ${
              previewTarget.kind === "PDF" ? "h-[88vh]" : "max-h-[90vh]"
            } flex flex-col overflow-hidden border border-hairline`}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-ink truncate">{previewTarget.title}</h4>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewTarget.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>แท็บใหม่</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-canvas cursor-pointer"
                  aria-label="ปิดตัวอย่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {previewTarget.kind === "PDF" ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <PdfDocumentViewer
                  key={previewTarget.url}
                  url={previewTarget.url}
                  title={previewTarget.title}
                  showBuiltInControls
                />
              </div>
            ) : (
              <div className="flex-1 overflow-auto p-4 bg-canvas flex items-center justify-center">
                <img
                  src={previewTarget.url}
                  alt={previewTarget.title}
                  className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-sm"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
