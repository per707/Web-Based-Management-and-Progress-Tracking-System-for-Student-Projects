"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AssignmentInputType,
  AssignmentSlotDraft,
  createCourseAssignmentAction,
  deleteCourseAssignmentAction,
  updateCourseAssignmentAction,
} from "@/actions/assignmentActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { getProgramLevelLabel } from "@/lib/permissions";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_SLOT_LABEL_LENGTH,
  MAX_TITLE_LENGTH,
} from "@/lib/textLimits";
import {
  Plus,
  FileText,
  Image as ImageIcon,
  Link2,
  Calendar,
  ArrowRight,
  Trash2,
  Edit3,
  Lock,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ClipboardCheck,
  X,
} from "lucide-react";

const THAI_DATE_TIME_FMT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "medium",
  timeStyle: "short",
});

function toBangkokDateTimeInput(d?: Date | string | null): string {
  if (!d) return "";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

function getSlotTypeMeta(type: string) {
  switch (type) {
    case "PDF":
      return {
        label: "ไฟล์ PDF",
        Icon: FileText,
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "IMAGE":
      return {
        label: "รูปภาพ",
        Icon: ImageIcon,
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      };
    default:
      return {
        label: "ลิงก์ URL",
        Icon: Link2,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
  }
}

function getStudentStatusBadge(status?: string | null) {
  switch (status) {
    case "APPROVED":
      return {
        label: "ผ่าน",
        className: "bg-status-success-bg text-status-success-fg",
      };
    case "SUBMITTED":
      return {
        label: "รอตรวจ",
        className: "bg-status-info-bg text-status-info-fg",
      };
    case "CHANGES_REQUESTED":
      return {
        label: "แก้ไข",
        className: "bg-status-danger-bg text-status-danger-fg",
      };
    default:
      return {
        label: "ยังไม่ส่ง",
        className: "bg-status-warning-bg text-status-warning-fg",
      };
  }
}

interface AssignmentsHubClientProps {
  userRole: string;
  isAdmin: boolean;
  isDefensePassed: boolean;
  tracks: Array<{
    id: string;
    code: string;
    level: string;
    majorName: string;
  }>;
  selectedTrackId: string;
  assignments: Array<{
    id: string;
    trackId: string;
    title: string;
    description: string | null;
    dueDate: string | Date | null;
    createdAt: string | Date;
    createdByName?: string | null;
    slots: Array<{
      id: string;
      sequence: number;
      label: string;
      inputType: string;
      isRequired: boolean;
    }>;
    mySubmission?: {
      id: string;
      status: string;
      submittedAt: string | Date;
      reviewComment: string | null;
    } | null;
    stats?: {
      eligibleGroups: number;
      approvedCount: number;
      pendingCount: number;
      changesCount: number;
      notSubmittedCount: number;
    };
  }>;
}

export function AssignmentsHubClient({
  userRole,
  isAdmin,
  isDefensePassed,
  tracks,
  selectedTrackId,
  assignments,
}: AssignmentsHubClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [targetTrackId, setTargetTrackId] = useState(selectedTrackId);
  const [slots, setSlots] = useState<AssignmentSlotDraft[]>([
    { label: "เอกสารประกอบการสอบ", inputType: "PDF", isRequired: true },
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const canManage = userRole === "INSTRUCTOR" || isAdmin;

  const openCreateModal = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setDueDate("");
    setTargetTrackId(selectedTrackId || tracks[0]?.id || "");
    setSlots([{ label: "เอกสารประกอบการสอบ", inputType: "PDF", isRequired: true }]);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEditModal = (a: AssignmentsHubClientProps["assignments"][number]) => {
    setEditingId(a.id);
    setTitle(a.title);
    setDescription(a.description || "");
    setDueDate(toBangkokDateTimeInput(a.dueDate));
    setTargetTrackId(a.trackId);
    setSlots(
      a.slots.length > 0
        ? a.slots.map((s) => ({
            id: s.id,
            label: s.label,
            inputType: s.inputType as AssignmentInputType,
            isRequired: s.isRequired,
          }))
        : [{ label: "เอกสารประกอบการสอบ", inputType: "PDF", isRequired: true }]
    );
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const addSlotRow = () => {
    if (slots.length >= 15) return;
    setSlots((prev) => [
      ...prev,
      { label: "", inputType: "LINK", isRequired: true },
    ]);
  };

  const removeSlotRow = (idx: number) => {
    if (slots.length <= 1) return;
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateSlotRow = (idx: number, patch: Partial<AssignmentSlotDraft>) => {
    setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleSaveAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("กรุณาระบุชื่อหัวข้อสอบย่อย");
      return;
    }
    if (slots.some((s) => !s.label.trim())) {
      setErrorMsg("กรุณาระบุชื่อช่องส่งงานให้ครบทุกช่อง");
      return;
    }

    const fd = new FormData();
    if (editingId) {
      fd.append("assignmentId", editingId);
    } else {
      fd.append("trackId", targetTrackId);
    }
    fd.append("title", title.trim());
    fd.append("description", description.trim());
    fd.append("dueDate", dueDate);
    fd.append("slots", JSON.stringify(slots));

    startTransition(async () => {
      const res = editingId
        ? await updateCourseAssignmentAction(fd)
        : await createCourseAssignmentAction(fd);

      if (res?.error) {
        setErrorMsg(res.error);
        return;
      }

      setIsModalOpen(false);
      router.refresh();
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    setActionError(null);
    startTransition(async () => {
      const res = await deleteCourseAssignmentAction(id);
      if (res?.error) {
        setActionError(res.error);
        return;
      }
      router.refresh();
    });
  };

  // Student gate: Must pass Topic Defense first
  if (userRole === "STUDENT" && !isDefensePassed) {
    return (
      <div className="bg-surface border border-dashed border-hairline rounded-3xl p-8 sm:p-10 text-center max-w-xl mx-auto my-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-canvas flex items-center justify-center mx-auto text-ink-muted">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-ink">ยังไม่เปิดใช้งานเมนูสอบย่อย</h2>
          <p className="text-xs sm:text-sm text-rose-600 font-medium">
            ต้องผ่านการสอบนำเสนอหัวข้อและได้รับอนุมัติ ทค.1 สมบูรณ์ก่อน จึงจะเข้าส่งงานสอบย่อยได้
          </p>
        </div>
        <Link
          href="/defense"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover transition"
        >
          <span>ไปหน้า ทค.1 และสอบหัวข้อ</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  const activeTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0];

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันลบหัวข้อสอบย่อย"
        description={`ต้องการลบหัวข้อ "${deleteTarget?.title || ""}" และข้อมูลไฟล์ที่นักศึกษาส่งในหัวข้อนี้ทั้งหมดใช่หรือไม่?`}
        confirmLabel="ยืนยันลบหัวข้อ"
        variant="danger"
        loading={isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              {canManage ? "อาจารย์ประจำวิชา • มอบหมายและตรวจงาน" : "สอบย่อยและงานที่ได้รับมอบหมาย"}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-ink tracking-tight mt-0.5">
            สอบย่อย
          </h2>
          <p className="text-xs text-ink-muted mt-1">
            {activeTrack
              ? `${getProgramLevelLabel(activeTrack.level)} • ${activeTrack.majorName}`
              : "ติดตามหัวข้อสอบย่อยและส่งงานตามช่องที่อาจารย์ประจำวิชากำหนด"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-primary hover:bg-primary-hover shadow-sm transition active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>สร้างหัวข้อสอบย่อย</span>
            </button>
          )}
        </div>
      </div>

      {/* Track selector for Instructor/Admin with multiple tracks */}
      {actionError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {actionError}
        </div>
      )}
      {canManage && tracks.length > 1 && (
        <div className="flex flex-wrap gap-1.5 bg-surface p-1.5 rounded-2xl border border-hairline w-fit">
          {tracks.map((t) => {
            const isSel = t.id === selectedTrackId;
            return (
              <Link
                key={t.id}
                href={`/assignments?trackId=${t.id}`}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  isSel
                    ? "bg-primary text-white shadow-2xs"
                    : "text-ink-secondary hover:bg-surface-tonal"
                }`}
              >
                {getProgramLevelLabel(t.level)} {t.majorName}
              </Link>
            );
          })}
        </div>
      )}

      {/* Assignments List */}
      {assignments.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-3xl p-12 text-center space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-primary flex items-center justify-center mx-auto">
            <ClipboardCheck className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-ink">ยังไม่มีหัวข้อสอบย่อยในสาขานี้</h3>
          <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
            {canManage
              ? "กดปุ่ม \"สร้างหัวข้อสอบย่อย\" เพื่อสร้างหัวข้อพร้อมกำหนดช่องส่งไฟล์ PDF รูปภาพ หรือลิงก์ผลงานให้นักศึกษา"
              : "เมื่ออาจารย์ประจำวิชาสร้างหัวข้อสอบย่อยใหม่ รายการจะแสดงที่นี่ทันที"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assignments.map((a) => {
            const studentBadge = getStudentStatusBadge(a.mySubmission?.status);
            const isOverdue =
              Boolean(a.dueDate) &&
              new Date(a.dueDate!).getTime() < Date.now() &&
              !a.mySubmission;
            return (
              <div
                key={a.id}
                className="bg-surface border border-hairline rounded-3xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-ink leading-snug break-words">
                        {a.title}
                      </h3>
                      {a.dueDate && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <p className="text-[11px] text-ink-muted flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            <span>กำหนดส่ง: {THAI_DATE_TIME_FMT.format(new Date(a.dueDate))} น.</span>
                          </p>
                          {userRole === "STUDENT" && isOverdue && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-status-danger-bg text-status-danger-fg">
                              เลยกำหนดส่ง
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {userRole === "STUDENT" ? (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${studentBadge.className}`}
                      >
                        {studentBadge.label}
                      </span>
                    ) : canManage ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(a)}
                          title="แก้ไขหัวข้อ"
                          className="p-1.5 rounded-lg text-ink-muted hover:text-primary hover:bg-surface-tonal transition cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: a.id, title: a.title })}
                          title="ลบหัวข้อ"
                          className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {a.description && (
                    <p className="text-xs text-ink-secondary line-clamp-2 break-words [overflow-wrap:anywhere] leading-relaxed">
                      {a.description}
                    </p>
                  )}

                  {/* Required Submission Slots */}
                  <div className="flex flex-wrap gap-1.5">
                    {a.slots.map((slot) => {
                      const meta = getSlotTypeMeta(slot.inputType);
                      const SlotIcon = meta.Icon;
                      return (
                        <span
                          key={slot.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border ${meta.badgeClass}`}
                        >
                          <SlotIcon className="w-3 h-3 shrink-0" />
                          <span>{slot.label}</span>
                          <span className="opacity-70">· {meta.label}</span>
                        </span>
                      );
                    })}
                  </div>

                  {userRole === "STUDENT" &&
                    a.mySubmission?.status === "CHANGES_REQUESTED" &&
                    a.mySubmission.reviewComment && (
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">
                          {a.mySubmission.reviewComment}
                        </span>
                      </div>
                    )}

                  {canManage && a.stats && (
                    <div className="grid grid-cols-4 gap-1.5 pt-1 text-center text-[11px]">
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-800">
                        <div className="font-bold text-sm">{a.stats.approvedCount}</div>
                        <div>ผ่าน</div>
                      </div>
                      <div className="p-2 rounded-xl bg-sky-50 text-sky-800">
                        <div className="font-bold text-sm">{a.stats.pendingCount}</div>
                        <div>รอตรวจ</div>
                      </div>
                      <div className="p-2 rounded-xl bg-rose-50 text-rose-800">
                        <div className="font-bold text-sm">{a.stats.changesCount}</div>
                        <div>แก้ไข</div>
                      </div>
                      <div className="p-2 rounded-xl bg-canvas text-ink-secondary">
                        <div className="font-bold text-sm">{a.stats.notSubmittedCount}</div>
                        <div>ยังไม่ส่ง</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                  <span className="text-[11px] text-ink-muted flex items-center gap-1">
                    {userRole === "STUDENT" ? (
                      a.mySubmission?.status === "APPROVED" ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>ตรวจผ่านแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          <span>ทั้งหมด {a.slots.length} ช่องส่งงาน</span>
                        </>
                      )
                    ) : (
                      <span>ทั้งหมด {a.stats?.eligibleGroups ?? 0} กลุ่มในสาขา</span>
                    )}
                  </span>

                  <Link
                    href={`/assignments/${a.id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover transition"
                  >
                    <span>
                      {canManage
                        ? "ตรวจงานและติดตามกลุ่ม"
                        : a.mySubmission?.status === "APPROVED"
                        ? "ดูงานที่ส่ง"
                        : a.mySubmission?.status === "CHANGES_REQUESTED"
                        ? "แก้ไขและส่งใหม่"
                        : "เปิดส่งงาน"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Assignment Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "แก้ไขหัวข้อสอบย่อย" : "สร้างหัวข้อสอบย่อย"}
          className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => !isPending && setIsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-hairline rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-ink">
                  {editingId ? "แก้ไขหัวข้อสอบย่อย" : "สร้างหัวข้อสอบย่อยใหม่"}
                </h3>
                <p className="text-xs text-ink-muted">
                  กำหนดหัวข้อและช่องสำหรับให้นักศึกษาส่งไฟล์ PDF รูปภาพ หรือลิงก์ Google Drive
                </p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-ink-muted hover:text-ink hover:bg-canvas transition"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignment} className="p-5 overflow-y-auto space-y-4 text-xs">
              {!editingId && tracks.length > 1 && (
                <div>
                  <label className="block font-semibold text-ink mb-1">สาขาวิชา *</label>
                  <select
                    value={targetTrackId}
                    onChange={(e) => setTargetTrackId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-hairline bg-surface text-ink"
                  >
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {getProgramLevelLabel(t.level)} • {t.majorName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-ink">ชื่อหัวข้อสอบย่อย *</label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {title.length}/{MAX_TITLE_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น สอบความก้าวหน้า 50% ของตัวเกม"
                  className="w-full p-2.5 rounded-xl border border-hairline bg-surface text-ink"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-ink">คำอธิบายเพิ่มเติม</label>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {description.length}/{MAX_DESCRIPTION_LENGTH.toLocaleString("th-TH")}
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="ระบุรายละเอียดสิ่งที่ต้องการให้นักศึกษาเตรียมส่ง..."
                  className="w-full p-2.5 rounded-xl border border-hairline bg-surface text-ink"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">กำหนดส่งงาน</label>
                <input
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full sm:w-64 p-2.5 rounded-xl border border-hairline bg-surface text-ink"
                />
                <p className="text-[11px] text-ink-muted mt-1">เว้นว่างได้หากไม่จำกัดวันส่ง</p>
              </div>

              {/* Dynamic Slots Builder */}
              <div className="space-y-2.5 pt-2 border-t border-hairline">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">ช่องสำหรับส่งงาน *</span>
                  <button
                    type="button"
                    onClick={addSlotRow}
                    disabled={slots.length >= 15}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-primary bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มช่องส่งงาน</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {slots.map((slot, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-2xl bg-canvas/70 border border-hairline grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <div className="sm:col-span-5">
                        <input
                          type="text"
                          required
                          maxLength={MAX_SLOT_LABEL_LENGTH}
                          value={slot.label}
                          onChange={(e) => updateSlotRow(idx, { label: e.target.value })}
                          placeholder={`ชื่อช่องที่ ${idx + 1} เช่น เอกสาร / ตัวเกม`}
                          className="w-full p-2 rounded-xl border border-hairline bg-surface text-xs"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <select
                          value={slot.inputType}
                          onChange={(e) =>
                            updateSlotRow(idx, {
                              inputType: e.target.value as AssignmentInputType,
                            })
                          }
                          className="w-full p-2 rounded-xl border border-hairline bg-surface text-xs font-medium"
                        >
                          <option value="PDF">ไฟล์ PDF</option>
                          <option value="IMAGE">ไฟล์รูปภาพ</option>
                          <option value="LINK">ลิงก์ Google Drive / URL</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2 flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 text-[11px] text-ink-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={slot.isRequired}
                            onChange={(e) =>
                              updateSlotRow(idx, { isRequired: e.target.checked })
                            }
                            className="rounded"
                          />
                          <span>บังคับส่ง</span>
                        </label>
                      </div>

                      <div className="sm:col-span-1 text-right">
                        <button
                          type="button"
                          disabled={slots.length <= 1}
                          onClick={() => removeSlotRow(idx)}
                          title="ลบช่องนี้"
                          className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 disabled:opacity-30 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-3 border-t border-hairline flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-ink-secondary bg-canvas hover:bg-surface-tonal transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover shadow-sm transition cursor-pointer"
                >
                  {isPending
                    ? "กำลังบันทึก..."
                    : editingId
                    ? "บันทึกการแก้ไข"
                    : "สร้างหัวข้อสอบย่อย"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
