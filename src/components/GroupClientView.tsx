"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  createProjectGroupAction,
  inviteMemberAction,
  respondInvitationAction,
  requestAdvisorAction,
  cancelAdvisorRequestAction,
  updateProjectGroupAction,
  leaveGroupAction,
  removeMemberAction,
  cancelInvitationAction,
  disbandProjectGroupAction,
} from "@/actions/groupAndDefenseActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ENGLISH_TITLE_HTML_PATTERN } from "@/lib/actionGuards";
import { MAX_COMMENT_LENGTH, MAX_TITLE_LENGTH } from "@/lib/textLimits";
import {
  Users,
  UserPlus,
  Lock,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  UserCheck,
  Send,
  X,
  Edit3,
  Trash2,
  Search,
  FolderPlus,
  Crown,
  Check,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LogOut,
  FileText,
  Download,
  UploadCloud,
} from "lucide-react";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface GroupClientViewProps {
  user: any;
  group: any;
  advisors: any[];
  pendingInvitations: any[];
}

export function GroupClientView({
  user,
  group,
  advisors,
  pendingInvitations,
}: GroupClientViewProps) {
  const [isPending, startTransition] = useTransition();
  const [inviteCode, setInviteCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit Title State
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  // Custom Confirm Dialog state (replaces all native browser confirm popups)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description?: React.ReactNode;
    confirmLabel?: string;
    variant?: "primary" | "warning" | "danger";
    onConfirm: () => void;
  } | null>(null);

  // Advisor Directory Modal / Sheet State
  const [isAdvisorModalOpen, setIsAdvisorModalOpen] = useState(false);
  const [advisorSearch, setAdvisorSearch] = useState("");
  const [selectedExpertiseTag, setSelectedExpertiseTag] = useState<string>("ALL");

  // Request Advisor + Mandatory TK1 PDF Modal State
  const [requestAdvisorTarget, setRequestAdvisorTarget] = useState<{
    id: string;
    name: string;
    department?: string | null;
  } | null>(null);
  const [requestTk1Note, setRequestTk1Note] = useState("");
  const [selectedTk1File, setSelectedTk1File] = useState<File | null>(null);
  const [isDraggingTk1, setIsDraggingTk1] = useState(false);

  const [canScrollChipsLeft, setCanScrollChipsLeft] = useState(false);
  const [canScrollChipsRight, setCanScrollChipsRight] = useState(false);
  const [isDraggingChips, setIsDraggingChips] = useState(false);

  const advisorTk1InputRef = useRef<HTMLInputElement | null>(null);
  const chipsScrollRef = useRef<HTMLDivElement | null>(null);
  const chipDragRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    dragged: false,
  });
  const modalOpenRef = useRef(false);
  const requestTargetOpenRef = useRef(false);
  const isPendingRef = useRef(false);
  const modalHistoryPushedRef = useRef(false);

  const updateChipScrollButtons = useCallback(() => {
    const el = chipsScrollRef.current;
    if (!el) {
      setCanScrollChipsLeft(false);
      setCanScrollChipsRight(false);
      return;
    }
    setCanScrollChipsLeft(el.scrollLeft > 2);
    setCanScrollChipsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  const scrollChipsBy = (delta: number) => {
    chipsScrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  useEffect(() => {
    modalOpenRef.current = isAdvisorModalOpen;
  }, [isAdvisorModalOpen]);

  useEffect(() => {
    requestTargetOpenRef.current = Boolean(requestAdvisorTarget);
  }, [requestAdvisorTarget]);

  useEffect(() => {
    isPendingRef.current = isPending;
  }, [isPending]);

  const openAdvisorDirectory = useCallback(() => {
    if (typeof window !== "undefined" && !modalHistoryPushedRef.current) {
      window.history.pushState(
        { ...(window.history.state || {}), __advisorDirectoryOpen: true },
        ""
      );
      modalHistoryPushedRef.current = true;
    }
    setIsAdvisorModalOpen(true);
  }, []);

  const closeAdvisorDirectory = useCallback(() => {
    setIsAdvisorModalOpen(false);
    setRequestAdvisorTarget(null);
    setSelectedTk1File(null);
    setIsDraggingTk1(false);
    if (advisorTk1InputRef.current) {
      advisorTk1InputRef.current.value = "";
    }
    if (modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = false;
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (modalOpenRef.current) {
        modalHistoryPushedRef.current = false;
        setIsAdvisorModalOpen(false);
        setRequestAdvisorTarget(null);
        setSelectedTk1File(null);
        setIsDraggingTk1(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && modalOpenRef.current && !isPendingRef.current) {
        if (requestTargetOpenRef.current) {
          setRequestAdvisorTarget(null);
          setSelectedTk1File(null);
          setIsDraggingTk1(false);
          if (advisorTk1InputRef.current) {
            advisorTk1InputRef.current.value = "";
          }
        } else {
          closeAdvisorDirectory();
        }
      }
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [closeAdvisorDirectory]);

  useEffect(() => {
    if (!isAdvisorModalOpen || requestAdvisorTarget) return;
    const el = chipsScrollRef.current;
    const rafId = window.requestAnimationFrame(updateChipScrollButtons);

    const onWheel = (e: WheelEvent) => {
      if (!el || el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el?.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", updateChipScrollButtons);
    return () => {
      window.cancelAnimationFrame(rafId);
      el?.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateChipScrollButtons);
    };
  }, [isAdvisorModalOpen, requestAdvisorTarget, advisors.length, updateChipScrollButtons]);

  // For invited student: accept / decline
  const handleInvitationResponse = (membershipId: string, accept: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await respondInvitationAction(membershipId, accept);
      if (res?.error) setErrorMsg(res.error);
      else setSuccessMsg(accept ? "ตอบรับเข้าร่วมกลุ่มเรียบร้อยแล้ว" : "ปฏิเสธคำเชิญเรียบร้อยแล้ว");
    });
  };

  // Invite member
  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || !group?.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      const res = await inviteMemberAction(group.id, inviteCode.trim());
      if (res?.error) setErrorMsg(res.error);
      else {
        setSuccessMsg(`ส่งคำเชิญให้นักศึกษารหัส ${inviteCode.trim()} เรียบร้อยแล้ว (รอเพื่อนกดยอมรับ)`);
        setInviteCode("");
      }
    });
  };

  // Cancel pending request to advisor
  const handleCancelAdvisorRequest = () => {
    if (!group?.id) return;
    setConfirmDialog({
      title: "ยืนยันยกเลิกคำขออาจารย์ที่ปรึกษา",
      description: `ต้องการยกเลิกคำขอที่ส่งถึง "${
        group.advisor?.name || "อาจารย์ที่ปรึกษา"
      }" เพื่อเลือกยื่นขออาจารย์ท่านอื่นใช่หรือไม่?`,
      confirmLabel: "ยืนยันยกเลิกคำขอ",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const res = await cancelAdvisorRequestAction(group.id);
          if (res?.error) setErrorMsg(res.error);
          else
            setSuccessMsg(
              "ยกเลิกคำขอที่ปรึกษาเรียบร้อยแล้ว ท่านสามารถเลือกยื่นขออาจารย์ท่านอื่นได้"
            );
        });
      },
    });
  };

  const handleSelectAdvisorTk1File = (file: File | null) => {
    if (!file) {
      setSelectedTk1File(null);
      if (advisorTk1InputRef.current) {
        advisorTk1InputRef.current.value = "";
      }
      return;
    }

    const isPdf =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.type === "application/pdf";
    if (!isPdf) {
      setErrorMsg("รองรับเฉพาะไฟล์เอกสารรูปแบบ .pdf เท่านั้น");
      setSelectedTk1File(null);
      if (advisorTk1InputRef.current) {
        advisorTk1InputRef.current.value = "";
      }
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("ขนาดไฟล์ต้องไม่เกิน 10 MB");
      setSelectedTk1File(null);
      if (advisorTk1InputRef.current) {
        advisorTk1InputRef.current.value = "";
      }
      return;
    }

    setErrorMsg(null);
    setSelectedTk1File(file);
  };

  // Request advisor (transitions inside unified dialog to ทค.1 PDF upload)
  const handleRequestAdvisor = (advisorId: string) => {
    if (!group?.id) return;
    const chosen = advisors.find((a) => a.id === advisorId);
    if (!chosen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedTk1File(null);
    setIsDraggingTk1(false);
    if (advisorTk1InputRef.current) {
      advisorTk1InputRef.current.value = "";
    }
    setRequestTk1Note(group.topicDefense?.tk1Note || "");
    setRequestAdvisorTarget({
      id: chosen.id,
      name: chosen.name,
      department: chosen.department,
    });
  };

  const handleSubmitAdvisorRequest = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!group?.id || !requestAdvisorTarget) return;
    if (!selectedTk1File) {
      setErrorMsg("กรุณาแนบไฟล์แบบเสนอหัวข้อ (ทค.1) รูปแบบ .pdf ก่อนกดส่ง");
      return;
    }

    const fd = new FormData();
    fd.set("groupId", group.id);
    fd.set("advisorId", requestAdvisorTarget.id);
    fd.set("tk1Note", requestTk1Note);
    fd.set("file", selectedTk1File);

    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await requestAdvisorAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          "ส่งคำขอเลือกอาจารย์ที่ปรึกษาพร้อมไฟล์ ทค.1 เรียบร้อยแล้ว! รออาจารย์ตรวจสอบและลงนามตอบรับ"
        );
        setSelectedTk1File(null);
        setRequestAdvisorTarget(null);
        closeAdvisorDirectory();
      }
    });
  };

  const isPendingAdvisor = group?.status === "PENDING_ADVISOR";
  const isTk1Approved = group?.topicDefense?.tk1Status === "APPROVED";
  const isDefensePassed = group?.topicDefense?.status === "PASSED";
  const canEditProjectTitle = Boolean(group && (!isDefensePassed || user?.role === "ADMIN"));

  const acceptedMembers = group?.members?.filter((m: any) => m.status === "ACCEPTED") || [];
  const pendingMembers = group?.members?.filter((m: any) => m.status === "PENDING") || [];
  const isLeader = acceptedMembers.some(
    (m: any) => m.userId === user?.id && m.roleInGroup === "LEADER"
  );

  const allExpertiseTags = Array.from(
    new Set(
      advisors.flatMap((a) =>
        String(a.expertise || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    )
  );

  const isCreateFocusMode = !group && user.role === "STUDENT";

  return (
    <div
      className={
        isCreateFocusMode
          ? "max-w-2xl mx-auto space-y-5"
          : "space-y-5 sm:space-y-6"
      }
    >
      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ""}
        description={confirmDialog?.description}
        confirmLabel={confirmDialog?.confirmLabel}
        variant={confirmDialog?.variant}
        loading={isPending}
        onConfirm={() => confirmDialog?.onConfirm()}
        onCancel={() => setConfirmDialog(null)}
      />

      {/* Page Header (shown only for non-student roles when no group is selected) */}
      {!group && user.role !== "STUDENT" && (
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-primary-on-container text-xs font-semibold">
            <Users className="w-3.5 h-3.5" strokeWidth={2} />
            <span>ขั้นตอนที่ 1 • กลุ่มและที่ปรึกษาโครงงาน</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            จัดตั้งกลุ่มโครงงานใหม่
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            ตั้งชื่อโครงงานเพื่อเริ่มต้น หรือกดตอบรับคำเชิญจากเพื่อน
          </p>
        </div>
      )}

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-status-danger-bg text-status-danger-fg text-xs sm:text-sm font-medium flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-status-success-bg text-status-success-fg text-xs sm:text-sm font-medium flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Pending Group Invitations Waiting for This Student */}
      {pendingInvitations.length > 0 && (
        <div className="bg-status-warning-bg/75 border border-amber-200/80 rounded-3xl p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-status-warning-fg shrink-0" />
            <h3 className="text-sm font-semibold text-ink">
              คำเชิญเข้าร่วมกลุ่มที่คุณได้รับ ({pendingInvitations.length} รายการ)
            </h3>
          </div>
          <div className="space-y-2.5">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="p-4 bg-surface rounded-2xl border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-ink truncate">{inv.group.titleTh}</h4>
                  <p className="text-xs text-ink-muted mt-0.5">
                    รหัสโครงงาน: <span className="font-mono font-medium">{inv.group.projectCode || "รอรหัส"}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleInvitationResponse(inv.id, true)}
                    disabled={isPending}
                    className="flex-1 sm:flex-none min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 transition"
                  >
                    ตอบรับเข้ากลุ่ม
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInvitationResponse(inv.id, false)}
                    disabled={isPending}
                    className="flex-1 sm:flex-none min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 transition"
                  >
                    ปฏิเสธ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 1: STUDENT HAS NO GROUP YET (Centered Single-Focus Layout)
         ========================================================================= */}
      {isCreateFocusMode && (
        <div className="space-y-5">
          {/* 1. Compact Horizontal Stepper */}
          <nav
            aria-label="ขั้นตอนการเริ่มต้นโครงงาน"
            className="flex items-start justify-between gap-2 sm:gap-3 px-1 pt-1"
          >
            <div className="flex items-start gap-2 shrink-0">
              <span className="w-6 h-6 rounded-full bg-primary text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                1
              </span>
              <div className="leading-tight">
                <span className="block text-xs sm:text-sm font-semibold text-ink">
                  ตั้งชื่อโครงงาน
                </span>
                <span className="block text-[11px] font-medium text-primary mt-0.5">
                  กำลังทำอยู่
                </span>
              </div>
            </div>

            <div className="h-px flex-1 bg-hairline mt-3 min-w-[16px]" aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0 text-ink-muted" title="เชิญเพื่อนร่วมทีม">
              <span className="w-6 h-6 rounded-full bg-canvas border border-hairline text-ink-secondary font-semibold text-[11px] flex items-center justify-center shrink-0">
                2
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm font-medium whitespace-nowrap">
                เชิญเพื่อนร่วมทีม
              </span>
            </div>

            <div className="h-px flex-1 bg-hairline mt-3 min-w-[16px]" aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0 text-ink-muted" title="ขออาจารย์ที่ปรึกษา">
              <span className="w-6 h-6 rounded-full bg-canvas border border-hairline text-ink-secondary font-semibold text-[11px] flex items-center justify-center shrink-0">
                3
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm font-medium whitespace-nowrap">
                ขออาจารย์ที่ปรึกษา
              </span>
            </div>
          </nav>

          {/* 2. Main Create Project Form Card */}
          <div className="bg-surface border border-hairline rounded-3xl p-5 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-primary-container text-primary-on-container flex items-center justify-center shrink-0">
                <FolderPlus className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div className="space-y-0.5 min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-ink">
                  สร้างโครงงานใหม่
                </h2>
                <p className="text-xs text-ink-muted leading-relaxed">
                  คุณจะเป็นหัวหน้าโครงงาน สามารถเพิ่มเพื่อนและแก้ไขชื่อได้จนกว่าจะสอบผ่าน ทค.1
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setErrorMsg(null);
                setSuccessMsg(null);
                const fd = new FormData(e.currentTarget);
                startTransition(async () => {
                  const res = await createProjectGroupAction(fd);
                  if (res?.error) setErrorMsg(res.error);
                });
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="create-title-th"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  ชื่อโครงงานภาษาไทย <span className="text-rose-500">*</span>
                </label>
                <input
                  id="create-title-th"
                  type="text"
                  name="titleTh"
                  maxLength={MAX_TITLE_LENGTH}
                  required
                  placeholder="เช่น ระบบบริหารจัดการและติดตามโครงงานนักศึกษา"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
              </div>

              <div>
                <label
                  htmlFor="create-title-en"
                  className="block text-xs font-semibold text-ink-secondary mb-1.5"
                >
                  ชื่อโครงงานภาษาอังกฤษ <span className="text-rose-500">*</span>
                </label>
                <input
                  id="create-title-en"
                  type="text"
                  name="titleEn"
                  maxLength={MAX_TITLE_LENGTH}
                  required
                  pattern={ENGLISH_TITLE_HTML_PATTERN}
                  title="กรุณากรอกเฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไปเท่านั้น (ห้ามใช้ภาษาไทยหรือภาษาอื่น)"
                  placeholder="เช่น Student Project Management System"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-canvas/70 focus:bg-surface border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                />
                <p className="text-[11px] text-ink-muted mt-1.5">
                  เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไป
                </p>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl font-semibold text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.99] disabled:opacity-50 shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <span>{isPending ? "กำลังสร้างโครงงาน..." : "สร้างโครงงานและดำเนินการต่อ"}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </form>
          </div>

          {/* 3. Slim Footer Banner: Advisor Directory Link */}
          <div className="bg-canvas/70 border border-hairline rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex -space-x-1.5 shrink-0">
                {advisors.slice(0, 3).map((adv) => (
                  <div
                    key={adv.id}
                    title={adv.name}
                    className="w-7 h-7 rounded-full bg-slate-200/90 text-slate-700 font-semibold text-[11px] flex items-center justify-center ring-2 ring-surface"
                  >
                    {adv.name?.charAt(0) || "อ"}
                  </div>
                ))}
              </div>
              <span className="text-xs text-ink-secondary leading-snug">
                ยังไม่แน่ใจว่าจะเลือกใคร? ดูความเชี่ยวชาญคณาจารย์{" "}
                <strong className="font-semibold text-ink">{advisors.length} ท่าน</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={openAdvisorDirectory}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface hover:bg-surface-tonal border border-hairline text-xs font-semibold text-ink transition shrink-0"
            >
              <span>ดูทำเนียบ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          STATE 2: GROUP EXISTS (Compact Stepper + Header + Flat 7:5 Equal Grid)
         ========================================================================= */}
      {group && (
        <div className="space-y-5">
          {/* Compact Horizontal Stepper */}
          <nav
            aria-label="ความคืบหน้าขั้นตอนโครงงาน"
            className="flex items-center justify-between gap-2 sm:gap-3 px-1"
          >
            <div className="flex items-center gap-2 shrink-0" title="ตั้งชื่อโครงงาน">
              <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm font-medium text-ink-secondary whitespace-nowrap">
                ตั้งชื่อโครงงาน
              </span>
            </div>

            <div className="h-px flex-1 bg-hairline min-w-[16px]" aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0" title="จัดการกลุ่มและที่ปรึกษา">
              {group.isLocked ? (
                <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              ) : (
                <span className="w-6 h-6 rounded-full bg-primary text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
              )}
              <span
                className={`text-xs sm:text-sm whitespace-nowrap ${
                  group.isLocked
                    ? "hidden sm:inline font-medium text-ink-secondary"
                    : "font-semibold text-ink"
                }`}
              >
                จัดการกลุ่มและที่ปรึกษา
              </span>
            </div>

            <div className="h-px flex-1 bg-hairline min-w-[16px]" aria-hidden="true" />

            <div className="flex items-center gap-2 shrink-0" title="ส่งแบบ ทค.1">
              {isTk1Approved ? (
                <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              ) : (
                <span
                  className={`w-6 h-6 rounded-full font-semibold text-[11px] flex items-center justify-center shrink-0 ${
                    group.isLocked
                      ? "bg-primary text-white font-bold"
                      : "bg-canvas border border-hairline text-ink-secondary"
                  }`}
                >
                  3
                </span>
              )}
              <span
                className={`text-xs sm:text-sm whitespace-nowrap ${
                  isTk1Approved
                    ? "font-medium text-ink-secondary"
                    : group.isLocked
                    ? "font-semibold text-ink"
                    : "hidden sm:inline font-medium text-ink-muted"
                }`}
              >
                ส่งแบบ ทค.1
              </span>
            </div>
          </nav>

          {/* Compact Project Header Card */}
          <div className="bg-surface border border-hairline rounded-3xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-canvas text-ink-secondary">
                  {group.projectCode || "PROJECT"}
                </span>

                {group.isLocked ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span>มีอาจารย์ที่ปรึกษาแล้ว (ล็อกสมาชิก)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>{isPendingAdvisor ? "รออาจารย์ที่ปรึกษาตอบรับ" : "รออาจารย์ที่ปรึกษา"}</span>
                  </span>
                )}

                {!canEditProjectTitle && (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                    <Lock className="w-3 h-3" />
                    <span>ล็อกชื่อโครงงานแล้ว (ผ่าน ทค.1)</span>
                  </span>
                )}
              </div>

              {canEditProjectTitle && !isEditingTitle && (
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-canvas border border-hairline transition shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>แก้ไขชื่อโครงงาน</span>
                </button>
              )}
            </div>

            {isEditingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  const fd = new FormData(e.currentTarget);
                  startTransition(async () => {
                    const res = await updateProjectGroupAction(fd);
                    if (res?.error) setErrorMsg(res.error);
                    else {
                      setSuccessMsg("อัปเดตชื่อโครงงานภาษาไทยและภาษาอังกฤษเรียบร้อยแล้ว");
                      setIsEditingTitle(false);
                    }
                  });
                }}
                className="mt-3 p-4 sm:p-5 rounded-2xl bg-canvas/70 border border-hairline space-y-3.5"
              >
                <input type="hidden" name="groupId" value={group.id} />
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    ชื่อโครงงานภาษาไทย *
                  </label>
                  <input
                    type="text"
                    name="titleTh"
                    maxLength={MAX_TITLE_LENGTH}
                    defaultValue={group.titleTh}
                    required
                    className="w-full min-h-[42px] text-sm px-3.5 py-2 rounded-xl border border-hairline bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    ชื่อโครงงานภาษาอังกฤษ (เฉพาะภาษาอังกฤษ) *
                  </label>
                  <input
                    type="text"
                    name="titleEn"
                    maxLength={MAX_TITLE_LENGTH}
                    defaultValue={group.titleEn || ""}
                    required
                    pattern={ENGLISH_TITLE_HTML_PATTERN}
                    title="กรุณากรอกเฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไปเท่านั้น (ห้ามใช้ภาษาไทยหรือภาษาอื่น)"
                    className="w-full min-h-[42px] text-sm px-3.5 py-2 rounded-xl border border-hairline bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-50 transition"
                  >
                    {isPending ? "กำลังบันทึก..." : "บันทึกชื่อโครงงาน"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingTitle(false)}
                    className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-ink-secondary bg-surface hover:bg-surface-tonal border border-hairline transition"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-2.5 min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-ink tracking-tight leading-snug">
                  {group.titleTh}
                </h2>
                {group.titleEn && (
                  <p className="text-xs sm:text-sm text-ink-muted mt-0.5">{group.titleEn}</p>
                )}
              </div>
            )}
          </div>

          {/* 7 : 5 Equal-Height Split Grid (Members vs Advisor) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Column (7 cols): Members & Invitations */}
            <div className="lg:col-span-7 flex">
              <div className="w-full flex flex-col bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
                  <h3 className="text-sm sm:text-base font-semibold text-ink flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} />
                    <span>สมาชิกในโครงงาน ({acceptedMembers.length} คน)</span>
                  </h3>
                  {!group.isLocked && (
                    <span className="text-xs text-ink-muted">
                      ทำเดี่ยวหรือเชิญเพื่อนเพิ่มได้
                    </span>
                  )}
                </div>

                {/* Flattened Accepted Members List */}
                <div className="divide-y divide-hairline">
                  {acceptedMembers.map((m: any) => {
                    const isLeaderMember = m.roleInGroup === "LEADER";
                    const isCurrentUser = m.userId === user.id;

                    return (
                      <div
                        key={m.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold text-xs shrink-0 ${
                              isLeaderMember
                                ? "bg-primary text-white"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {m.user?.name?.charAt(0) || "น"}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">
                              {m.user?.name}
                              {isCurrentUser && (
                                <span className="text-ink-muted font-normal ml-1">(คุณ)</span>
                              )}
                            </p>
                            <p className="text-xs text-ink-muted">
                              รหัสนักศึกษา {m.user?.studentCode || "-"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isLeaderMember ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-status-warning-bg text-status-warning-fg inline-flex items-center gap-1">
                              <Crown className="w-3 h-3" />
                              <span>หัวหน้ากลุ่ม</span>
                            </span>
                          ) : (
                            <span className="text-xs text-ink-muted font-medium">
                              สมาชิก
                            </span>
                          )}

                          {!group.isLocked && isLeader && !isLeaderMember && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDialog({
                                  title: "ยืนยันการลบสมาชิกออกจากกลุ่ม",
                                  description: `คุณต้องการลบ "${m.user.name}" ออกจากกลุ่มโครงงานนี้ใช่หรือไม่?`,
                                  confirmLabel: "ยืนยันลบสมาชิก",
                                  variant: "danger",
                                  onConfirm: () => {
                                    setConfirmDialog(null);
                                    startTransition(async () => {
                                      const res = await removeMemberAction(group.id, m.userId);
                                      if (res?.error) setErrorMsg(res.error);
                                      else
                                        setSuccessMsg(`ลบ ${m.user.name} ออกจากกลุ่มเรียบร้อยแล้ว`);
                                    });
                                  },
                                });
                              }}
                              title="ลบสมาชิกออกจากกลุ่ม"
                              aria-label="ลบสมาชิกออกจากกลุ่ม"
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-ink-muted hover:text-rose-600 hover:bg-rose-50 transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Outgoing Pending Invitations */}
                {pendingMembers.length > 0 && (
                  <div className="pt-3 mt-1 border-t border-hairline space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-status-warning-fg">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>คำเชิญที่รอเพื่อนกดตอบรับ ({pendingMembers.length} คน)</span>
                    </div>

                    <div className="divide-y divide-hairline/70">
                      {pendingMembers.map((m: any) => (
                        <div
                          key={m.id}
                          className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-ink">{m.user?.name}</span>
                            <span className="text-ink-muted ml-2">
                              ({m.user?.studentCode || "-"})
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-warning-bg text-status-warning-fg">
                              รอเพื่อนตอบรับ
                            </span>
                            {isLeader && !group.isLocked && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDialog({
                                    title: "ยืนยันยกเลิกคำเชิญเข้ากลุ่ม",
                                    description: `ต้องการยกเลิกคำเชิญที่ส่งให้ "${
                                      m.user?.name || "นักศึกษา"
                                    }" ใช่หรือไม่?`,
                                    confirmLabel: "ยืนยันยกเลิกคำเชิญ",
                                    variant: "warning",
                                    onConfirm: () => {
                                      setConfirmDialog(null);
                                      startTransition(async () => {
                                        const res = await cancelInvitationAction(m.id);
                                        if (res?.error) setErrorMsg(res.error);
                                        else setSuccessMsg("ยกเลิกคำเชิญเรียบร้อยแล้ว");
                                      });
                                    },
                                  });
                                }}
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                ยกเลิกคำเชิญ
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Invite Member Form (Leader only & unlocked) */}
                {!group.isLocked && isLeader && (
                  <div className="mt-auto pt-4 border-t border-hairline">
                    <label
                      htmlFor="invite-student-code"
                      className="block text-xs font-semibold text-ink-secondary mb-2"
                    >
                      เชิญเพื่อนเข้าร่วมกลุ่ม (รหัสนักศึกษา)
                    </label>
                    <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <UserPlus className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="invite-student-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={11}
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, "").slice(0, 11))}
                          placeholder="กรอกรหัสนักศึกษา 11 หลัก เช่น 68319081002"
                          className="w-full min-h-[42px] text-sm pl-10 pr-3.5 py-2 rounded-xl bg-canvas/70 focus:bg-surface border border-hairline text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isPending || !inviteCode.trim()}
                        className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-40 transition shrink-0"
                      >
                        ส่งคำเชิญ
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column (5 cols): Advisor Card */}
            <div className="lg:col-span-5 flex">
              {group.advisor ? (
                <div className="w-full flex flex-col bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline">
                    <h3 className="text-sm sm:text-base font-semibold text-ink flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} />
                      <span>อาจารย์ที่ปรึกษาโครงงาน</span>
                    </h3>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-primary text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {group.advisor.name?.charAt(0) || "อ"}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-ink-muted block truncate">
                        {group.advisor.department || "อาจารย์ที่ปรึกษาโครงงาน"}
                      </span>
                      <h4 className="text-base font-bold text-ink leading-snug">
                        {group.advisor.name}
                      </h4>
                      {group.advisor.email && (
                        <p className="text-xs text-ink-secondary mt-0.5 truncate">
                          {group.advisor.email}
                        </p>
                      )}
                    </div>
                  </div>

                  {group.advisor.expertise && (
                    <div className="flex flex-wrap gap-1.5">
                      {String(group.advisor.expertise)
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean)
                        .map((tag) => (
                          <span
                            key={tag}
                            className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-canvas text-ink-secondary"
                          >
                            {tag}
                          </span>
                        ))}
                    </div>
                  )}

                  {group.advisor.bio && (
                    <p className="text-xs text-ink-secondary leading-relaxed whitespace-pre-wrap">
                      {group.advisor.bio}
                    </p>
                  )}

                  <div className="mt-auto pt-3.5 border-t border-hairline space-y-3">
                    {group.isLocked ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-fg">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ตอบรับเป็นที่ปรึกษาแล้ว (ทค.1 ส่วนที่ 1/3)</span>
                      </span>
                    ) : (
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-fg">
                          <Clock className="w-3.5 h-3.5" />
                          <span>รออาจารย์ตอบรับคำขอ</span>
                        </span>
                        {isLeader && (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5">
                            <button
                              type="button"
                              onClick={openAdvisorDirectory}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              ดูอาจารย์ท่านอื่น
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelAdvisorRequest}
                              disabled={isPending}
                              className="text-xs font-semibold text-rose-600 hover:underline"
                            >
                              ยกเลิกคำขอนี้
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Attached TK1 PDF preview / download (uses protected signed backup once advisor accepts) */}
                    {(() => {
                      const advisorCardTk1Url = group.isLocked
                        ? group.topicDefense?.tk1SignedBackupUrl ||
                          group.topicDefense?.tk1FileUrl
                        : group.topicDefense?.tk1FileUrl;
                      if (!advisorCardTk1Url) return null;
                      const isSignedBackup = Boolean(
                        group.isLocked && group.topicDefense?.tk1SignedBackupUrl
                      );

                      return (
                        <div className="pt-3 border-t border-hairline/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                            <div className="min-w-0">
                              <span className="font-semibold text-ink block truncate">
                                {group.topicDefense?.tk1FileName || "ทค.1.pdf"}
                              </span>
                              {isSignedBackup && (
                                <span className="text-[11px] text-emerald-700 block">
                                  ฉบับที่อาจารย์ลงนามล่าสุด
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={advisorCardTk1Url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-xl bg-surface border border-hairline text-primary font-semibold hover:bg-primary-container/40 transition"
                            >
                              เปิดดู
                            </a>
                            <a
                              href={`${advisorCardTk1Url}?download=1`}
                              className="px-2.5 py-1 rounded-xl bg-surface border border-hairline text-ink-secondary font-semibold hover:bg-canvas inline-flex items-center gap-1 transition"
                            >
                              <Download className="w-3 h-3" />
                              <span>ดาวน์โหลด</span>
                            </a>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div className="w-full flex flex-col bg-surface border border-hairline rounded-3xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  <div className="pb-3 border-b border-hairline space-y-1">
                    <h3 className="text-sm sm:text-base font-semibold text-ink flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} />
                      <span>อาจารย์ที่ปรึกษา</span>
                    </h3>
                    <p className="text-xs text-ink-muted leading-relaxed">
                      ยื่นคำขอได้ทีละ 1 ท่านหลังรวมกลุ่มครบ
                    </p>
                  </div>

                  <div className="flex items-center gap-3 py-5">
                    <div className="flex -space-x-2 shrink-0">
                      {advisors.slice(0, 5).map((adv) => (
                        <div
                          key={adv.id}
                          title={adv.name}
                          className="w-8 h-8 rounded-full bg-emerald-100/80 text-emerald-800 font-semibold text-xs flex items-center justify-center ring-2 ring-surface"
                        >
                          {adv.name?.charAt(0) || "อ"}
                        </div>
                      ))}
                    </div>
                    <span className="text-xs font-medium text-ink-secondary">
                      พร้อมรับคำขอ {advisors.length} ท่าน
                    </span>
                  </div>

                  <div className="mt-auto pt-4 border-t border-hairline">
                    <button
                      type="button"
                      onClick={openAdvisorDirectory}
                      className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>เปิดทำเนียบและเลือกอาจารย์ที่ปรึกษา</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Minimalist Destructive Footer (Leave / Disband when unlocked) */}
          {!group.isLocked && (
            <div className="pt-4 border-t border-hairline text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-ink-muted">
                ออกจากกลุ่มหรือยุบกลุ่มได้เฉพาะช่วงที่ยังไม่มีอาจารย์ที่ปรึกษาตอบรับ
              </p>

              <div className="flex items-center gap-2 shrink-0">
                {!isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDialog({
                        title: "ยืนยันการออกจากกลุ่มโครงงาน",
                        description:
                          "คุณแน่ใจหรือไม่ว่าต้องการออกจากกลุ่มนี้? หากออกแล้วคุณจะสามารถไปสร้างกลุ่มใหม่หรือเข้าร่วมกลุ่มอื่นได้",
                        confirmLabel: "ยืนยันออกจากกลุ่ม",
                        variant: "danger",
                        onConfirm: () => {
                          setConfirmDialog(null);
                          startTransition(async () => {
                            const res = await leaveGroupAction(group.id);
                            if (res?.error) setErrorMsg(res.error);
                            else setSuccessMsg("ออกจากกลุ่มเรียบร้อยแล้ว");
                          });
                        },
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>ออกจากกลุ่ม</span>
                  </button>
                )}

                {isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDialog({
                        title: "ยืนยันการยุบกลุ่มโครงงาน",
                        description:
                          "คุณแน่ใจหรือไม่ว่าต้องการยุบกลุ่มโครงงานนี้? ข้อมูลกลุ่มจะถูกลบและสมาชิกทุกคนจะกลายเป็นอิสระ",
                        confirmLabel: "ยืนยันยุบกลุ่ม",
                        variant: "danger",
                        onConfirm: () => {
                          setConfirmDialog(null);
                          startTransition(async () => {
                            const res = await disbandProjectGroupAction(group.id);
                            if (res?.error) setErrorMsg(res.error);
                            else setSuccessMsg("ยุบกลุ่มโครงงานเรียบร้อยแล้ว");
                          });
                        },
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ยุบกลุ่มโครงงาน</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          UNIFIED DIALOG (Mobile Full-Screen / Desktop Modal):
          1) ทำเนียบอาจารย์ที่ปรึกษา  <--Shared Axis Transition-->  2) ส่งคำขอ + แนบ ทค.1
         ========================================================================= */}
      {isAdvisorModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-stretch sm:items-center justify-center sm:p-6"
          onClick={() => !isPending && closeAdvisorDirectory()}
          role="dialog"
          aria-modal="true"
          aria-label={
            requestAdvisorTarget
              ? "ยื่นขออาจารย์ที่ปรึกษาพร้อมแนบไฟล์ ทค.1"
              : "ทำเนียบอาจารย์ที่ปรึกษาโครงงาน"
          }
        >
          <div
            className={`bg-surface w-full h-[100dvh] rounded-none border-0 sm:h-auto sm:max-h-[86vh] sm:rounded-3xl sm:border sm:border-hairline shadow-2xl ${
              requestAdvisorTarget ? "sm:max-w-xl" : "sm:max-w-4xl"
            } transition-[max-width] duration-200 flex flex-col overflow-hidden animate-in fade-in sm:zoom-in-95 duration-200`}
            onClick={(e) => e.stopPropagation()}
          >
            {requestAdvisorTarget && group ? (
              <div
                key={requestAdvisorTarget.id}
                className="flex flex-col flex-1 min-h-0 animate-in fade-in slide-in-from-right-4 duration-200"
              >
                {/* Shared-Axis Header with Back Button */}
                <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0 bg-surface">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setErrorMsg(null);
                        setRequestAdvisorTarget(null);
                        setSelectedTk1File(null);
                        setIsDraggingTk1(false);
                        if (advisorTk1InputRef.current) {
                          advisorTk1InputRef.current.value = "";
                        }
                      }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-canvas transition shrink-0"
                      aria-label="ย้อนกลับไปรายชื่ออาจารย์"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-primary block">
                        ขั้นตอนที่ 1/3 • ขอแต่งตั้งอาจารย์ที่ปรึกษา
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-ink truncate">
                        ส่งคำขอถึง {requestAdvisorTarget.name}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={closeAdvisorDirectory}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition shrink-0"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Shared-Axis Form Body + Sticky Footer */}
                <form
                  onSubmit={handleSubmitAdvisorRequest}
                  className="flex flex-col flex-1 min-h-0"
                >
                  <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                    {errorMsg && (
                      <div className="p-3.5 rounded-2xl bg-status-danger-bg text-status-danger-fg font-medium flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {group.topicDefense?.tk1FileUrl?.toLowerCase().endsWith(".pdf") ? (
                      <div className="p-3.5 rounded-2xl bg-canvas border border-hairline space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-ink flex items-center gap-1.5 min-w-0">
                            <FileText className="w-4 h-4 text-primary shrink-0" />
                            <span className="truncate">
                              ไฟล์ ทค.1 จากคำขอก่อนหน้า ({group.topicDefense.tk1FileName || "ทค.1.pdf"})
                            </span>
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={group.topicDefense.tk1FileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-xl bg-surface border border-hairline text-primary font-semibold hover:bg-primary-container/40 transition"
                            >
                              เปิดดู
                            </a>
                            <a
                              href={`${group.topicDefense.tk1FileUrl}?download=1`}
                              className="px-2.5 py-1 rounded-xl bg-surface border border-hairline text-ink-secondary font-semibold hover:bg-canvas inline-flex items-center gap-1 transition"
                            >
                              <Download className="w-3 h-3" />
                              <span>ดาวน์โหลด</span>
                            </a>
                          </div>
                        </div>
                        <p className="text-[11px] text-ink-muted leading-relaxed">
                          ระบบจะไม่ส่งไฟล์เดิมให้อัตโนมัติ กรุณาตรวจสอบและแนบไฟล์ .pdf ด้านล่างเพื่อให้อาจารย์ลงนามอิเล็กทรอนิกส์
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-950 text-xs leading-relaxed">
                        แนบไฟล์แบบเสนอหัวข้อ (ทค.1) รูปแบบ .pdf เพื่อให้อาจารย์ที่ปรึกษาตรวจสอบและลงนามอิเล็กทรอนิกส์เมื่อตอบรับ (หากต้องการแก้ไขภายหลังขณะรอตอบรับ สามารถยกเลิกคำขอแล้วยื่นใหม่ได้)
                      </div>
                    )}

                    {/* PDF Dropzone */}
                    <div>
                      <label className="block font-semibold text-ink mb-2">
                        แนบไฟล์แบบเสนอหัวข้อ ทค.1 (.pdf เท่านั้น){" "}
                        <span className="text-rose-500">*</span>
                      </label>

                      <input
                        ref={advisorTk1InputRef}
                        type="file"
                        name="file"
                        accept=".pdf,application/pdf"
                        className="sr-only"
                        onChange={(e) =>
                          handleSelectAdvisorTk1File(e.target.files?.[0] || null)
                        }
                      />

                      {!selectedTk1File ? (
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => advisorTk1InputRef.current?.click()}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              advisorTk1InputRef.current?.click();
                            }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingTk1(true);
                          }}
                          onDragLeave={() => setIsDraggingTk1(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingTk1(false);
                            const droppedFile = e.dataTransfer.files?.[0] || null;
                            handleSelectAdvisorTk1File(droppedFile);
                          }}
                          className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            isDraggingTk1
                              ? "border-primary bg-emerald-50/80"
                              : "border-hairline bg-canvas/50 hover:bg-canvas hover:border-primary/60"
                          }`}
                        >
                          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-2.5">
                            <UploadCloud className="w-5 h-5" strokeWidth={1.75} />
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-ink">
                            คลิกเพื่อเลือกไฟล์ หรือลากไฟล์ ทค.1 (.pdf) มาวางที่นี่
                          </p>
                          <p className="text-[11px] text-ink-muted mt-1">
                            รองรับเฉพาะไฟล์ .pdf ขนาดไม่เกิน 10 MB
                          </p>
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" strokeWidth={1.75} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                                {selectedTk1File.name}
                              </p>
                              <p className="text-[11px] text-emerald-800 mt-0.5">
                                {formatFileSize(selectedTk1File.size)} • PDF พร้อมส่ง
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleSelectAdvisorTk1File(null)}
                            className="w-8 h-8 rounded-xl flex items-center justify-center text-ink-secondary hover:text-rose-600 hover:bg-white transition shrink-0"
                            aria-label="ลบไฟล์ที่เลือก"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="font-semibold text-ink">
                          สรุปแนวคิด / ข้อความถึงอาจารย์ที่ปรึกษา (ไม่บังคับ)
                        </label>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {requestTk1Note.length}/{MAX_COMMENT_LENGTH}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={MAX_COMMENT_LENGTH}
                        value={requestTk1Note}
                        onChange={(e) => setRequestTk1Note(e.target.value)}
                        placeholder="เช่น ขออนุญาตยื่นแบบ ทค.1 โครงงานพัฒนาเว็บแอปพลิเคชัน..."
                        className="w-full p-3 rounded-xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Sticky Action Footer */}
                  <div className="px-5 sm:px-6 py-3.5 border-t border-hairline bg-surface flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setErrorMsg(null);
                        setRequestAdvisorTarget(null);
                        setSelectedTk1File(null);
                        setIsDraggingTk1(false);
                        if (advisorTk1InputRef.current) {
                          advisorTk1InputRef.current.value = "";
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-ink-secondary hover:bg-canvas transition"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>ย้อนกลับ</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isPending || !selectedTk1File}
                      className="px-5 py-2.5 rounded-xl font-semibold text-xs text-white bg-primary hover:bg-primary-hover disabled:opacity-45 inline-flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPending ? "กำลังส่งคำขอ..." : "ยืนยันส่งคำขอและแนบ ทค.1"}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-0 animate-in fade-in slide-in-from-left-3 duration-200">
                {/* Advisor Directory Header */}
                <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-hairline flex items-start sm:items-center justify-between gap-4 shrink-0 bg-surface">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-ink">
                      ทำเนียบอาจารย์ที่ปรึกษาโครงงาน ({advisors.length} ท่าน)
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {group
                        ? "ตรวจสอบความเชี่ยวชาญและโครงงานที่อาจารย์ดูแลอยู่ก่อนตัดสินใจยื่นคำขอ"
                        : "สำรวจข้อมูลอาจารย์ล่วงหน้า (เมื่อสร้างกลุ่มแล้วจึงจะกดยื่นขอเป็นที่ปรึกษาได้)"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={closeAdvisorDirectory}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition shrink-0"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Pinned Search & Category Chips */}
                {(() => {
                  const filteredAdvisors = advisors.filter((a) => {
                    const q = advisorSearch.trim().toLowerCase();
                    const matchesSearch =
                      !q ||
                      String(a.name || "").toLowerCase().includes(q) ||
                      String(a.expertise || "").toLowerCase().includes(q) ||
                      String(a.bio || "").toLowerCase().includes(q) ||
                      String(a.department || "").toLowerCase().includes(q);

                    const matchesTag =
                      selectedExpertiseTag === "ALL" ||
                      String(a.expertise || "")
                        .split(",")
                        .map((t) => t.trim())
                        .includes(selectedExpertiseTag);

                    return matchesSearch && matchesTag;
                  });

                  const renderBioWithLinks = (bioText: string) => {
                    const urlRegex = /(https?:\/\/[^\s]+)/g;
                    const parts = bioText.split(urlRegex);
                    return parts.map((part, idx) =>
                      /^https?:\/\//.test(part) ? (
                        <a
                          key={idx}
                          href={part}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary font-semibold underline break-all hover:opacity-80"
                        >
                          {part}
                        </a>
                      ) : (
                        <span key={idx}>{part}</span>
                      )
                    );
                  };

                  return (
                    <>
                      <div className="px-5 sm:px-6 py-3 border-b border-hairline bg-surface space-y-2.5 shrink-0">
                        <div className="relative">
                          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={advisorSearch}
                            onChange={(e) => setAdvisorSearch(e.target.value)}
                            placeholder="ค้นหาชื่ออาจารย์, ความเชี่ยวชาญ (AI, Web, IoT, Network, Game)..."
                            className="w-full min-h-[42px] text-sm pl-10 pr-9 py-2 rounded-xl bg-canvas/80 focus:bg-surface border border-hairline text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                          />
                          {advisorSearch && (
                            <button
                              type="button"
                              onClick={() => setAdvisorSearch("")}
                              aria-label="ล้างคำค้นหา"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ink-muted hover:text-ink"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {allExpertiseTags.length > 0 && (
                          <div className="relative">
                            <div
                              ref={chipsScrollRef}
                              onScroll={updateChipScrollButtons}
                              onMouseDown={(e) => {
                                const el = chipsScrollRef.current;
                                if (!el || el.scrollWidth <= el.clientWidth) return;
                                chipDragRef.current = {
                                  active: true,
                                  startX: e.pageX,
                                  startScrollLeft: el.scrollLeft,
                                  dragged: false,
                                };
                                setIsDraggingChips(true);
                              }}
                              onMouseMove={(e) => {
                                const drag = chipDragRef.current;
                                const el = chipsScrollRef.current;
                                if (!drag.active || !el) return;
                                const dx = e.pageX - drag.startX;
                                if (Math.abs(dx) > 4) {
                                  drag.dragged = true;
                                }
                                if (drag.dragged) {
                                  el.scrollLeft = drag.startScrollLeft - dx;
                                }
                              }}
                              onMouseUp={() => {
                                chipDragRef.current.active = false;
                                setIsDraggingChips(false);
                              }}
                              onMouseLeave={() => {
                                chipDragRef.current.active = false;
                                chipDragRef.current.dragged = false;
                                setIsDraggingChips(false);
                              }}
                              onClickCapture={(e) => {
                                if (chipDragRef.current.dragged) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  chipDragRef.current.dragged = false;
                                }
                              }}
                              className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 select-none ${
                                canScrollChipsLeft ? "pl-8 sm:pl-9" : ""
                              } ${canScrollChipsRight ? "pr-8 sm:pr-9" : ""} ${
                                isDraggingChips ? "cursor-grabbing" : "sm:cursor-grab"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedExpertiseTag("ALL")}
                                className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 transition ${
                                  selectedExpertiseTag === "ALL"
                                    ? "bg-primary text-white"
                                    : "bg-canvas text-ink-secondary hover:bg-surface-tonal"
                                }`}
                              >
                                ทั้งหมด ({advisors.length})
                              </button>
                              {allExpertiseTags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => setSelectedExpertiseTag(tag)}
                                  className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 transition ${
                                    selectedExpertiseTag === tag
                                      ? "bg-primary text-white"
                                      : "bg-canvas text-ink-secondary hover:bg-surface-tonal"
                                  }`}
                                >
                                  {tag}
                                </button>
                              ))}
                            </div>

                            {canScrollChipsLeft && (
                              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pr-5 bg-gradient-to-r from-surface via-surface/90 to-transparent">
                                <button
                                  type="button"
                                  onClick={() => scrollChipsBy(-220)}
                                  aria-label="เลื่อนหมวดหมู่ไปทางซ้าย"
                                  className="pointer-events-auto hidden sm:flex w-7 h-7 rounded-full bg-surface border border-hairline shadow-xs items-center justify-center text-ink-secondary hover:text-ink hover:bg-canvas transition"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                              </div>
                            )}

                            {canScrollChipsRight && (
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pl-5 bg-gradient-to-l from-surface via-surface/90 to-transparent">
                                <button
                                  type="button"
                                  onClick={() => scrollChipsBy(220)}
                                  aria-label="เลื่อนหมวดหมู่ไปทางขวา"
                                  className="pointer-events-auto hidden sm:flex w-7 h-7 rounded-full bg-surface border border-hairline shadow-xs items-center justify-center text-ink-secondary hover:text-ink hover:bg-canvas transition"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Scrollable Advisor Profile Cards */}
                      <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-canvas/50">
                        {filteredAdvisors.length === 0 ? (
                          <div className="p-10 text-center text-sm text-ink-muted bg-surface rounded-3xl border border-hairline">
                            ไม่พบอาจารย์ที่ปรึกษาที่ตรงกับคำค้นหา
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredAdvisors.map((adv) => {
                              const advisedList = adv.advisedGroups || [];
                              const advisedCount =
                                adv._count?.advisedGroups ?? advisedList.length;
                              const isCurrentAdvisor = group?.advisorId === adv.id;
                              const isPendingThis = isCurrentAdvisor && isPendingAdvisor;
                              const tags = String(adv.expertise || "")
                                .split(",")
                                .map((t) => t.trim())
                                .filter(Boolean);

                              return (
                                <div
                                  key={adv.id}
                                  className={`p-5 rounded-3xl border bg-surface flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                                    isCurrentAdvisor
                                      ? "border-primary ring-2 ring-primary/15"
                                      : "border-hairline hover:border-emerald-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                                  }`}
                                >
                                  <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200/70 font-bold text-sm flex items-center justify-center shrink-0">
                                          {adv.name?.charAt(0) || "อ"}
                                        </div>
                                        <div className="min-w-0">
                                          <h4 className="text-sm font-bold text-ink truncate">
                                            {adv.name}
                                          </h4>
                                          <p className="text-xs text-ink-muted truncate">
                                            {adv.department || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์"}
                                          </p>
                                          {adv.email && (
                                            <p className="text-[11px] text-ink-secondary truncate">
                                              {adv.email}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-canvas text-ink-secondary shrink-0">
                                        ดูแล {advisedCount} กลุ่ม
                                      </span>
                                    </div>

                                    {tags.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5">
                                        {tags.map((tag) => (
                                          <span
                                            key={tag}
                                            className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100"
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    <div className="p-3.5 rounded-2xl bg-canvas/75 text-xs text-ink-secondary space-y-1">
                                      <span className="text-[11px] font-semibold text-ink block">
                                        แนวทางการรับเป็นที่ปรึกษา & หัวข้อที่สนใจ
                                      </span>
                                      <p className="whitespace-pre-wrap leading-relaxed">
                                        {adv.bio
                                          ? renderBioWithLinks(adv.bio)
                                          : "ยินดีให้คำปรึกษาโครงงานนักศึกษาทั้งระดับ ปวช. และ ปวส. ในสาขาที่เกี่ยวข้อง"}
                                      </p>
                                    </div>

                                    {advisedList.length > 0 && (
                                      <div className="space-y-1 text-xs">
                                        <span className="font-semibold text-ink-muted block">
                                          โครงงานในความดูแลปัจจุบัน ({advisedCount}):
                                        </span>
                                        <ul className="space-y-1 text-ink-secondary">
                                          {advisedList.slice(0, 3).map((gItem: any) => (
                                            <li
                                              key={gItem.id}
                                              className="truncate flex items-center gap-1.5"
                                            >
                                              <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-canvas text-ink">
                                                {gItem.projectCode || "PRJ"}
                                              </span>
                                              <span className="truncate">{gItem.titleTh}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </div>

                                  {/* Context-Aware Action Footer */}
                                  <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                                    {!group ? (
                                      <span className="text-xs text-ink-muted font-medium">
                                        สร้างโครงงานก่อนจึงจะกดยื่นขอเป็นที่ปรึกษาได้
                                      </span>
                                    ) : group.isLocked && isCurrentAdvisor ? (
                                      <span className="text-xs font-semibold text-status-success-fg inline-flex items-center gap-1.5">
                                        <CheckCircle2 className="w-4 h-4" />
                                        <span>อาจารย์ที่ปรึกษาของกลุ่มคุณ</span>
                                      </span>
                                    ) : group.isLocked ? (
                                      <span className="text-xs text-ink-muted">
                                        กลุ่มของคุณมีที่ปรึกษาแล้ว
                                      </span>
                                    ) : !isLeader ? (
                                      <span className="text-xs text-ink-muted">
                                        เฉพาะหัวหน้ากลุ่มเท่านั้นที่ยื่นขอได้
                                      </span>
                                    ) : isPendingThis ? (
                                      <div className="flex items-center justify-between w-full gap-2">
                                        <span className="text-xs font-semibold text-status-warning-fg inline-flex items-center gap-1">
                                          <Clock className="w-3.5 h-3.5" />
                                          <span>รออาจารย์ตอบรับ</span>
                                        </span>
                                        <button
                                          type="button"
                                          onClick={handleCancelAdvisorRequest}
                                          disabled={isPending}
                                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 transition"
                                        >
                                          ยกเลิกคำขอ
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleRequestAdvisor(adv.id)}
                                        disabled={isPending || isPendingAdvisor}
                                        className="w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-40 transition flex items-center justify-center gap-1.5"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>
                                          {isPendingAdvisor
                                            ? "มีคำขอค้างอยู่ (ยกเลิกคำขอเดิมก่อน)"
                                            : `ยื่นขอ ${adv.name.split(" ")[0]} เป็นที่ปรึกษา`}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
