"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  studentSubmitTk1Action,
  studentCancelTk1SubmissionAction,
  instructorReviewTk1Action,
  studentInviteExpertAction,
  studentCancelOrReinviteExpertAction,
  expertRespondDefenseInvitationAction,
  expertWithdrawDefenseAction,
  studentRequestInstructorDefenseAction,
  instructorApproveDefenseRequestAction,
  defensePostponeOrRejectScheduleAction,
  instructorStartDefenseExamAction,
  instructorRevertStartDefenseAction,
  instructorApproveWithoutDefenseAction,
  studentSubmitDefenseConditionAction,
  toggleTrackDefenseOpenAction,
} from "@/actions/groupAndDefenseActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ExpandableText } from "@/components/ExpandableText";
import { Time24Picker } from "@/components/Time24Picker";
import { PdfSignerModal, Tk1SignStage } from "@/components/pdf-signer/PdfSignerModal";
import { getProgramLevelLabel } from "@/lib/permissions";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import {
  CalendarCheck,
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  Lock,
  ArrowRight,
  ArrowLeft,
  FileText,
  Download,
  PenTool,
  UserCheck,
  CheckCircle2,
  Send,
  Upload,
  UploadCloud,
  Check,
  X,
  Edit3,
  Info,
  MessageSquare,
  Power,
  Award,
  Search,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Play,
  ExternalLink,
  Link2,
  DoorOpen,
  Users,
} from "lucide-react";

interface DefenseClientViewProps {
  user: any;
  group: any;
  eligibleGroups?: any[];
  teachers?: any[];
  managedTracks?: any[];
  isDeptHead?: boolean;
  isAdmin?: boolean;
  expertActiveQueueCounts?: Record<string, number>;
  committeeBusySlots?: Array<{ scheduledDate: string; roleLabels: string[] }>;
}

type DefenseHubStage = "HUB" | "TOPIC" | "FINAL";

type InstructorFilter =
  | "ACTIVE"
  | "TK1_PENDING"
  | "DEFENSE_QUEUE"
  | "SCHEDULED"
  | "CONDITIONAL"
  | "REVISION"
  | "PASSED";

interface PendingConfirmState {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "warning" | "danger";
  onConfirm: () => void;
}

function toLocalDatePart(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimePart(dateInput?: string | Date | null): string {
  if (!dateInput) return "13:00";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "13:00";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ExpandableFeedbackText({
  text,
  emptyLabel = "ยังไม่มีความเห็น",
}: {
  text?: string | null;
  emptyLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const content = (text || "").trim();

  if (!content) {
    return <span className="text-slate-400 italic">{emptyLabel}</span>;
  }

  const isLong = content.length > 220 || content.split("\n").length > 4;

  return (
    <div className="space-y-1 min-w-0">
      <p
        className={`text-slate-600 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed ${
          !expanded && isLong ? "line-clamp-4" : ""
        }`}
      >
        {content}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover transition"
        >
          <span>{expanded ? "ย่อลง" : "อ่านทั้งหมด"}</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      )}
    </div>
  );
}

function formatThaiDateTime24h(dateStr: string, timeStr: string): string {
  if (!dateStr || !timeStr) return "";
  const d = new Date(`${dateStr}T${timeStr}`);
  if (Number.isNaN(d.getTime())) return "";
  const dateFormatted = d.toLocaleDateString("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${dateFormatted} เวลา ${timeStr} น.`;
}

function formatThaiExamDateParts(dateInput?: string | Date | null): {
  dateLabel: string;
  timeLabel: string;
} {
  if (!dateInput) return { dateLabel: "-", timeLabel: "" };
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return { dateLabel: "-", timeLabel: "" };
  const weekday = d.toLocaleDateString("th-TH", { weekday: "short" });
  const dateText = d.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const pad = (n: number) => String(n).padStart(2, "0");
  const timeLabel = `${pad(d.getHours())}:${pad(d.getMinutes())} น.`;
  return {
    dateLabel: `${weekday} ${dateText}`,
    timeLabel,
  };
}

function formatExamRoom(room?: string | null): string {
  const trimmed = (room || "").trim();
  if (!trimmed) return "-";
  return trimmed.startsWith("ห้อง") ? trimmed : `ห้อง ${trimmed}`;
}

function resolveRequiredClearances(def: any) {
  const hasAnyExplicit =
    Boolean(def?.requireAdvisorClearance) ||
    Boolean(def?.requireExpertClearance) ||
    Boolean(def?.requireInstructorClearance);
  return {
    reqAdvisor: hasAnyExplicit ? Boolean(def?.requireAdvisorClearance) : true,
    reqExpert: Boolean(def?.requireExpertClearance),
    reqInstructor: Boolean(def?.requireInstructorClearance),
  };
}

export function DefenseClientView({
  user,
  group,
  eligibleGroups = [],
  teachers = [],
  managedTracks = [],
  isAdmin = false,
  expertActiveQueueCounts = {},
  committeeBusySlots = [],
}: DefenseClientViewProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Top-level Hub Stage: Teachers go straight to TOPIC appointments with stage tabs; Students/Instructors start at 2-card HUB
  const [activeStage, setActiveStage] = useState<DefenseHubStage>(
    user.role === "ADVISOR" ? "TOPIC" : "HUB"
  );

  // Global Confirm Popup state for this view
  const [confirmDialog, setConfirmDialog] = useState<PendingConfirmState | null>(null);

  // Instructor Filter (Default to ACTIVE so passed/completed items don't stay stuck!)
  const [activeFilter, setActiveFilter] = useState<InstructorFilter>("ACTIVE");

  // Advisor & Expert Smart Queue filters & collapsible comments
  const [advisorStatusFilter, setAdvisorStatusFilter] = useState<
    "ALL" | "ACTION" | "SCHEDULED"
  >("ALL");
  const [advisorRoleFilter, setAdvisorRoleFilter] = useState<
    "ALL" | "ADVISOR" | "EXPERT"
  >("ALL");

  // TK1 Review & Floating Electronic Signing state (Instructor)
  const [tk1Comments, setTk1Comments] = useState<Record<string, string>>({});
  const [expandedTk1GroupId, setExpandedTk1GroupId] = useState<string | null>(null);
  const [tk1SigningTarget, setTk1SigningTarget] = useState<{
    groupId: string;
    groupCode?: string | null;
    projectTitle: string;
    pdfUrl: string;
    stage: Tk1SignStage;
    defaultComment?: string;
  } | null>(null);

  // Expert Reject / Withdraw inline state
  const [rejectingGroupId, setRejectingGroupId] = useState<string | null>(null);
  const [withdrawingGroupId, setWithdrawingGroupId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("ติดภารกิจทางวิชาการ");

  // Postpone / Reschedule inline state (shared across Advisor, Expert, Instructor)
  const [postponingGroupId, setPostponingGroupId] = useState<string | null>(null);
  const [postponeReason, setPostponeReason] = useState<string>("");

  // Student TK1 + Topic Defense Form states
  const defense = group?.topicDefense;
  const [tk1NoteInput, setTk1NoteInput] = useState<string>(defense?.tk1Note || "");
  const tk1FileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedTk1File, setSelectedTk1File] = useState<File | null>(null);
  const [selectedTk1PreviewUrl, setSelectedTk1PreviewUrl] = useState<string | null>(null);
  const [dismissedPreparedTk1, setDismissedPreparedTk1] = useState<boolean>(false);
  const [isDraggingTk1, setIsDraggingTk1] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedTk1File) {
      setSelectedTk1PreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedTk1File);
    setSelectedTk1PreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedTk1File]);
  const [isExpertModalOpen, setIsExpertModalOpen] = useState<boolean>(false);
  const [expertSearch, setExpertSearch] = useState<string>("");
  const [selectedExpertTag, setSelectedExpertTag] = useState<string>("ALL");
  const [inviteExpertTarget, setInviteExpertTarget] = useState<any | null>(null);
  const [expertInviteDetails, setExpertInviteDetails] = useState<string>("");

  const [canScrollExpertChipsLeft, setCanScrollExpertChipsLeft] = useState(false);
  const [canScrollExpertChipsRight, setCanScrollExpertChipsRight] = useState(false);
  const [isDraggingExpertChips, setIsDraggingExpertChips] = useState(false);
  const expertChipsScrollRef = useRef<HTMLDivElement | null>(null);
  const expertChipDragRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    dragged: false,
  });

  const updateExpertChipScrollButtons = useCallback(() => {
    const el = expertChipsScrollRef.current;
    if (!el) {
      setCanScrollExpertChipsLeft(false);
      setCanScrollExpertChipsRight(false);
      return;
    }
    setCanScrollExpertChipsLeft(el.scrollLeft > 2);
    setCanScrollExpertChipsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  const scrollExpertChipsBy = (delta: number) => {
    expertChipsScrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  useEffect(() => {
    if (!isExpertModalOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        if (inviteExpertTarget) {
          setInviteExpertTarget(null);
        } else {
          setIsExpertModalOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);

    if (inviteExpertTarget) {
      return () => window.removeEventListener("keydown", onKeyDown);
    }

    const el = expertChipsScrollRef.current;
    const rafId = window.requestAnimationFrame(updateExpertChipScrollButtons);

    const onWheel = (e: WheelEvent) => {
      if (!el || el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el?.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", updateExpertChipScrollButtons);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(rafId);
      el?.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateExpertChipScrollButtons);
    };
  }, [
    isExpertModalOpen,
    inviteExpertTarget,
    isPending,
    teachers.length,
    updateExpertChipScrollButtons,
  ]);
  const [proposedDatePart, setProposedDatePart] = useState<string>("");
  const [proposedTimePart, setProposedTimePart] = useState<string>("13:00");
  const [proposedRoom, setProposedRoom] = useState<string>("");
  const [proposedLink, setProposedLink] = useState<string>(defense?.presentationLink || "");
  const [proposedDetails, setProposedDetails] = useState<string>("");
  const [showEditProposal, setShowEditProposal] = useState<boolean>(false);
  const [showStudentPostponeForm, setShowStudentPostponeForm] = useState<boolean>(false);
  const [studentPostponeReason, setStudentPostponeReason] = useState<string>("");

  useEffect(() => {
    if (!showStudentPostponeForm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmDialog && !isPending) {
        setShowStudentPostponeForm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showStudentPostponeForm, confirmDialog, isPending]);
  const [conditionNoteInput, setConditionNoteInput] = useState<string>("");
  const [conditionLinkInput, setConditionLinkInput] = useState<string>(
    defense?.conditionLink || ""
  );

  // Student Status Flags
  const tk1Status: string = defense?.tk1Status || "NOT_SUBMITTED";
  const isTk1Approved = tk1Status === "APPROVED";
  const isTk1PendingInstructor = tk1Status === "PENDING_INSTRUCTOR";
  const isTk1InstructorApproved = tk1Status === "INSTRUCTOR_APPROVED";
  const isTk1PendingDeptHead = tk1Status === "PENDING_DEPT_HEAD";
  const isTk1PassedInstructor =
    isTk1InstructorApproved || isTk1PendingDeptHead || isTk1Approved;
  const isTk1ChangesRequested =
    tk1Status === "CHANGES_REQUESTED_INSTRUCTOR" ||
    tk1Status === "CHANGES_REQUESTED_DEPT_HEAD";

  const preparedTk1Url = !isTk1ChangesRequested
    ? (defense?.tk1FileUrl?.toLowerCase().endsWith(".pdf") ? defense.tk1FileUrl : null) ||
      (defense?.tk1SignedBackupUrl?.toLowerCase().endsWith(".pdf")
        ? defense.tk1SignedBackupUrl
        : null)
    : null;
  const usingPreparedTk1 = Boolean(
    preparedTk1Url && !selectedTk1File && !dismissedPreparedTk1
  );

  const isDefensePassed = defense?.status === "PASSED";
  const isConditionalPassed = defense?.status === "CONDITIONAL_PASSED";
  const isRevisionRequired = defense?.status === "REVISION_REQUIRED";
  const isMissed = defense?.status === "MISSED";
  const isRevisionOrMissed = isRevisionRequired || isMissed;
  const isExpertAccepted = defense?.expertStatus === "ACCEPTED";
  const isExpertPending = defense?.expertStatus === "PENDING";
  const isInstructorRequested = defense?.status === "INSTRUCTOR_REQUESTED";
  const isScheduled = defense?.status === "SCHEDULED";
  const isInProgress = defense?.status === "IN_PROGRESS";

  const isTrackTopicOpen = group?.track?.isTopicDefenseOpen !== false;
  const isTrackFinalOpen = Boolean(group?.track?.isFinalDefenseOpen);
  const totalWeeks: number = group?.track?.totalWeeks || 18;

  const availableExperts = teachers.filter((t) => t.id !== group?.advisorId);
  const allExpertTags = Array.from(
    new Set(
      teachers.flatMap((t) =>
        String(t.expertise || "")
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean)
      )
    )
  );

  // ========================== ACTIVE FILTERING FOR ADVISOR & EXPERT ==========================
  // 1 group = 1 unified card. Immediately hide cancelled, rejected, PASSED, or CONDITIONAL_PASSED where this teacher is NOT required (or already cleared)!
  const activeAdvisorAndExpertGroups = eligibleGroups.filter((g) => {
    const def = g.topicDefense;
    const st = def?.status || "WAITING_TK1";
    const isMyAdvisee = g.advisorId === user.id;
    const isMyExpert =
      def?.expertId === user.id && def?.expertStatus !== "REJECTED" && def?.expertStatus !== "NONE";

    if (!isMyAdvisee && !isMyExpert) return false;

    // Never keep PASSED items stuck in the active appointment list
    if (st === "PASSED") return false;

    // For CONDITIONAL_PASSED: ONLY show to the specific committee member(s) ticked to verify edits who haven't cleared yet!
    if (st === "CONDITIONAL_PASSED") {
      const { reqAdvisor, reqExpert } = resolveRequiredClearances(def);
      const pendingForMeAsAdvisor = isMyAdvisee && reqAdvisor && !def?.advisorClearedAt;
      const pendingForMeAsExpert = isMyExpert && reqExpert && !def?.expertClearedAt;
      return pendingForMeAsAdvisor || pendingForMeAsExpert;
    }

    return true;
  });

  // ========================== INSTRUCTOR FILTERING ==========================
  const isInstructorGroupActive = (g: any) => {
    const def = g.topicDefense;
    const tk1 = def?.tk1Status || "NOT_SUBMITTED";
    const st = def?.status || "WAITING_TK1";

    if (st === "PASSED") return false;
    if (tk1 === "PENDING_INSTRUCTOR") return true;
    if (tk1 !== "APPROVED") return false;

    if (st === "CONDITIONAL_PASSED") {
      const { reqInstructor } = resolveRequiredClearances(def);
      return reqInstructor && !def?.instructorClearedAt;
    }

    return ["INSTRUCTOR_REQUESTED", "SCHEDULED", "IN_PROGRESS"].includes(st);
  };

  const matchesFilter = (g: any, f: InstructorFilter) => {
    const def = g.topicDefense;
    const tk1 = def?.tk1Status || "NOT_SUBMITTED";
    const st = def?.status || "WAITING_TK1";

    if (f === "ACTIVE") return isInstructorGroupActive(g);
    if (f === "TK1_PENDING") return tk1 === "PENDING_INSTRUCTOR";
    if (f === "DEFENSE_QUEUE") {
      return (
        tk1 === "APPROVED" &&
        ![
          "PASSED",
          "CONDITIONAL_PASSED",
          "SCHEDULED",
          "IN_PROGRESS",
          "REVISION_REQUIRED",
          "MISSED",
        ].includes(st)
      );
    }
    if (f === "SCHEDULED") return st === "SCHEDULED" || st === "IN_PROGRESS";
    if (f === "CONDITIONAL") return st === "CONDITIONAL_PASSED";
    if (f === "REVISION") return st === "REVISION_REQUIRED" || st === "MISSED";
    if (f === "PASSED") return st === "PASSED";
    return true;
  };

  const filterCounts: Record<InstructorFilter, number> = {
    ACTIVE: eligibleGroups.filter((g) => matchesFilter(g, "ACTIVE")).length,
    TK1_PENDING: eligibleGroups.filter((g) => matchesFilter(g, "TK1_PENDING")).length,
    DEFENSE_QUEUE: eligibleGroups.filter((g) => matchesFilter(g, "DEFENSE_QUEUE")).length,
    SCHEDULED: eligibleGroups.filter((g) => matchesFilter(g, "SCHEDULED")).length,
    CONDITIONAL: eligibleGroups.filter((g) => matchesFilter(g, "CONDITIONAL")).length,
    REVISION: eligibleGroups.filter((g) => matchesFilter(g, "REVISION")).length,
    PASSED: eligibleGroups.filter((g) => matchesFilter(g, "PASSED")).length,
  };

  const filteredGroups = eligibleGroups.filter((g) => matchesFilter(g, activeFilter));

  // ========================== HANDLERS ==========================

  const handleToggleTrackDefense = (
    track: any,
    defenseType: "TOPIC" | "FINAL",
    nextOpen: boolean
  ) => {
    const label =
      defenseType === "TOPIC" ? "การสอบนำเสนอหัวข้อ (ทค.1)" : "การสอบประเมินโครงการ (ทค.3)";
    setConfirmDialog({
      title: `${nextOpen ? "เปิด" : "ปิด"}ระบบ${label}`,
      description: `ยืนยันการ${nextOpen ? "เปิดให้ดำเนินการ" : "ปิดรับคำร้องชั่วคราว"}สำหรับสาขา "${getProgramLevelLabel(
        track.level
      )} • ${track.majorName}" ใช่หรือไม่?`,
      confirmLabel: nextOpen ? "ยืนยันเปิดระบบสอบ" : "ยืนยันปิดชั่วคราว",
      variant: nextOpen ? "primary" : "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("trackId", track.id);
        fd.append("defenseType", defenseType);
        fd.append("isOpen", String(nextOpen));
        startTransition(async () => {
          const res = await toggleTrackDefenseOpenAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else
            setSuccessMsg(
              `${nextOpen ? "เปิด" : "ปิด"}${label} ของสาขา ${track.majorName} เรียบร้อยแล้ว`
            );
        });
      },
    });
  };

  const handleSelectTk1File = (file: File | null) => {
    if (!file) {
      setSelectedTk1File(null);
      if (tk1FileInputRef.current) {
        tk1FileInputRef.current.value = "";
      }
      return;
    }

    const isPdf =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.type === "application/pdf";
    if (!isPdf) {
      setErrorMsg("รองรับเฉพาะไฟล์เอกสารรูปแบบ .pdf เท่านั้น");
      setSelectedTk1File(null);
      if (tk1FileInputRef.current) {
        tk1FileInputRef.current.value = "";
      }
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("ขนาดไฟล์ต้องไม่เกิน 10 MB");
      setSelectedTk1File(null);
      if (tk1FileInputRef.current) {
        tk1FileInputRef.current.value = "";
      }
      return;
    }

    setErrorMsg(null);
    setSelectedTk1File(file);
  };

  const handleSubmitTk1 = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!group?.id) return;
    if (!selectedTk1File && !usingPreparedTk1) {
      setErrorMsg("กรุณาแนบไฟล์แบบเสนอหัวข้อ (ทค.1) รูปแบบ .pdf ก่อนกดส่ง");
      return;
    }

    const fd = new FormData();
    fd.set("groupId", group.id);
    fd.set("tk1Note", tk1NoteInput);
    if (selectedTk1File) {
      fd.set("file", selectedTk1File);
    } else if (usingPreparedTk1) {
      fd.set("usePreparedFile", "1");
    }

    const submittingFileName =
      selectedTk1File?.name || defense?.tk1FileName || "ทค.1.pdf";
    const isResubmittingToDeptHead = tk1Status === "CHANGES_REQUESTED_DEPT_HEAD";
    const isSubmittingToDeptHead =
      isTk1InstructorApproved || isResubmittingToDeptHead;

    setConfirmDialog({
      title: isResubmittingToDeptHead
        ? "ยืนยันส่งแก้ไขแบบ ทค.1 กลับหัวหน้าแผนกวิชา"
        : isTk1InstructorApproved
        ? "ยืนยันส่งแบบ ทค.1 ให้หัวหน้าแผนกวิชา (ลำดับที่ 3/3)"
        : "ยืนยันการยื่นแบบเสนอหัวข้อ (ทค.1)",
      description: isSubmittingToDeptHead
        ? `ไฟล์ที่จะส่ง: "${submittingFileName}" — กรุณาตรวจสอบไฟล์ ทค.1 ให้เรียบร้อยก่อนส่ง ต้องการส่งคำร้อง ทค.1 ไปยังหัวหน้าแผนกวิชา (ลำดับที่ 3/3) ตอนนี้ใช่หรือไม่?`
        : `ไฟล์ที่จะส่ง: "${submittingFileName}" — กรุณาตรวจสอบไฟล์ ทค.1 ให้เรียบร้อยก่อนส่ง ต้องการส่งคำร้องแบบ ทค.1 ให้อาจารย์ประจำวิชาพิจารณา (ลำดับที่ 2/3) ตอนนี้ใช่หรือไม่?`,
      confirmLabel: isSubmittingToDeptHead ? "ยืนยันส่งให้หัวหน้าแผนกวิชา" : "ยืนยันส่ง ทค.1",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const res = await studentSubmitTk1Action(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setSelectedTk1File(null);
            setDismissedPreparedTk1(false);
            if (tk1FileInputRef.current) tk1FileInputRef.current.value = "";
            setSuccessMsg(
              res?.nextTk1Status === "PENDING_DEPT_HEAD"
                ? "ส่งคำร้องแบบ ทค.1 ไปยังหัวหน้าแผนกวิชา (ลำดับที่ 3/3) เรียบร้อยแล้ว รอหัวหน้าแผนกวิชาลงนาม"
                : "ยื่นคำร้องขออนุมัติแบบเสนอหัวข้อ (ทค.1) เรียบร้อยแล้ว รออาจารย์ประจำวิชาตรวจสอบ"
            );
          }
        });
      },
    });
  };

  const handleCancelTk1Submission = () => {
    if (!group?.id) return;
    setConfirmDialog({
      title: "ยืนยันยกเลิกการส่งคำร้อง ทค.1",
      description:
        "ระบบจะดึงคำร้อง ทค.1 ออกจากคิวรอตรวจของอาจารย์ทันที เพื่อให้ท่านเปลี่ยนไฟล์แนบหรือแก้ไขข้อความแล้วกดส่งใหม่อีกครั้ง ต้องการยกเลิกการส่งใช่หรือไม่?",
      confirmLabel: "ยืนยันยกเลิกการส่ง",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const res = await studentCancelTk1SubmissionAction(group.id);
          if (res?.error) setErrorMsg(res.error);
          else {
            setSelectedTk1File(null);
            setDismissedPreparedTk1(false);
            if (tk1FileInputRef.current) tk1FileInputRef.current.value = "";
            setSuccessMsg(
              "ยกเลิกการส่งคำร้อง ทค.1 เรียบร้อยแล้ว สามารถตรวจสอบหรือเปลี่ยนไฟล์แล้วกดส่งใหม่ได้"
            );
          }
        });
      },
    });
  };

  const handleInstructorTk1Decision = (
    groupId: string,
    decision: "APPROVE" | "REQUEST_CHANGES"
  ) => {
    const comment = (tk1Comments[groupId] || "").trim();
    if (decision === "REQUEST_CHANGES" && !comment) {
      setErrorMsg("กรุณาระบุเหตุผลหรือสิ่งที่ต้องแก้ไขในช่องความเห็นก่อนส่งกลับ");
      return;
    }

    const targetGroup = eligibleGroups.find((item) => item.id === groupId);
    const pdfUrl = targetGroup?.topicDefense?.tk1FileUrl as string | null | undefined;
    if (decision === "APPROVE" && pdfUrl && pdfUrl.toLowerCase().endsWith(".pdf")) {
      setErrorMsg(null);
      setSuccessMsg(null);
      setTk1SigningTarget({
        groupId,
        groupCode: targetGroup?.projectCode,
        projectTitle: targetGroup?.titleTh || "",
        pdfUrl,
        stage: "INSTRUCTOR_APPROVE",
        defaultComment: comment,
      });
      return;
    }

    setConfirmDialog({
      title:
        decision === "APPROVE"
          ? "ยืนยันอนุมัติ ทค.1 (อาจารย์ประจำวิชา)"
          : "ยืนยันส่งกลับแก้ไข ทค.1",
      description:
        decision === "APPROVE"
          ? "บันทึกผลอนุมัติ ทค.1 (2/3) และเตรียมไฟล์ให้นักศึกษากดส่งต่อหัวหน้าแผนกวิชา (ด่าน 3/3)"
          : `ส่งกลับให้นักศึกษาแก้ไขตามเหตุผล: "${comment}"`,
      confirmLabel: decision === "REQUEST_CHANGES" ? "ส่งกลับแก้ไข" : "ยืนยันอนุมัติ",
      variant: decision === "REQUEST_CHANGES" ? "danger" : "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", groupId);
        fd.append("decision", decision);
        if (comment) fd.append("comment", comment);

        startTransition(async () => {
          const res = await instructorReviewTk1Action(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setSuccessMsg(
              decision === "APPROVE"
                ? "อนุมัติ ทค.1 (ระดับประจำวิชา) เรียบร้อยแล้ว เตรียมไฟล์ให้นักศึกษากดส่งต่อหัวหน้าแผนก"
                : "ส่งคำร้อง ทค.1 กลับให้นักศึกษาแก้ไขเรียบร้อยแล้ว"
            );
            setExpandedTk1GroupId(null);
          }
        });
      },
    });
  };

  const handleSubmitExpertInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!group?.id || !inviteExpertTarget) return;
    if (inviteExpertTarget.id === group.advisorId) {
      setErrorMsg("ไม่สามารถเลือกอาจารย์ที่ปรึกษาของกลุ่มตนเองเป็นผู้เชี่ยวชาญได้");
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    const fd = new FormData();
    fd.append("groupId", group.id);
    fd.append("expertId", inviteExpertTarget.id);
    fd.append("expertInviteDetails", expertInviteDetails);

    startTransition(async () => {
      const res = await studentInviteExpertAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ส่งคำเชิญอาจารย์ผู้เชี่ยวชาญเรียบร้อยแล้ว รอการตอบรับในระบบ");
        setExpertInviteDetails("");
        setInviteExpertTarget(null);
        setIsExpertModalOpen(false);
      }
    });
  };

  const handleCancelOrReinviteExpert = () => {
    setConfirmDialog({
      title: "ยืนยันยกเลิกคำร้องนัดสอบ / เปลี่ยนผู้เชี่ยวชาญ",
      description:
        "เมื่อยืนยันแล้ว คำเชิญผู้เชี่ยวชาญและข้อมูลวันนัดสอบที่เสนอไว้จะถูกรีเซ็ต เพื่อให้ท่านเลือกเชิญอาจารย์ผู้เชี่ยวชาญท่านใหม่ได้ทันที",
      confirmLabel: "ยืนยันเปลี่ยนอาจารย์",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", group.id);

        startTransition(async () => {
          const res = await studentCancelOrReinviteExpertAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setShowEditProposal(false);
            setSuccessMsg("ยกเลิกและรีเซ็ตเรียบร้อยแล้ว สามารถเลือกเชิญอาจารย์ท่านใหม่ได้ทันที");
          }
        });
      },
    });
  };

  const handleExpertRespond = (
    defenseId: string,
    response: "ACCEPT" | "REJECT",
    reason?: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("defenseId", defenseId);
    fd.append("response", response);
    if (reason) fd.append("reason", reason);

    startTransition(async () => {
      const res = await expertRespondDefenseInvitationAction(fd);
      if (res?.error) setErrorMsg(res.error);
      else {
        setRejectingGroupId(null);
        setSuccessMsg(
          response === "ACCEPT"
            ? "ตอบรับเป็นกรรมการผู้เชี่ยวชาญเรียบร้อยแล้ว"
            : "ปฏิเสธคำเชิญเรียบร้อยแล้ว ระบบได้แจ้งนักศึกษาแล้ว"
        );
      }
    });
  };

  const handleExpertWithdraw = (defenseId: string, reason?: string) => {
    setConfirmDialog({
      title: "ยืนยันถอนตัวจากการเป็นกรรมการผู้เชี่ยวชาญ",
      description:
        "รายการนี้จะถูกนำออกจากตารางนัดของท่านทันที และระบบจะแจ้งเตือนนักศึกษาให้เชิญผู้เชี่ยวชาญท่านใหม่แทน",
      confirmLabel: "ยืนยันถอนตัว",
      variant: "danger",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("defenseId", defenseId);
        if (reason) fd.append("reason", reason);

        startTransition(async () => {
          const res = await expertWithdrawDefenseAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setWithdrawingGroupId(null);
            setSuccessMsg("ถอนตัวจากการเป็นกรรมการสอบเรียบร้อยแล้ว");
          }
        });
      },
    });
  };

  const handleRequestInstructorDefense = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!proposedDatePart || !proposedTimePart) {
      setErrorMsg("กรุณาระบุวันที่และเวลา (24 ชม.) ที่เสนอขอสอบ");
      return;
    }
    const combinedProposed = `${proposedDatePart}T${proposedTimePart}`;
    const previewDateTime = new Date(combinedProposed);
    if (Number.isNaN(previewDateTime.getTime())) {
      setErrorMsg("รูปแบบวันและเวลาสอบไม่ถูกต้อง");
      return;
    }

    const fd = new FormData(e.currentTarget);
    fd.set("groupId", group.id);
    fd.set("proposedDate", combinedProposed);
    fd.set("room", proposedRoom);
    fd.set("presentationLink", proposedLink);
    fd.set("instructorRequestDetails", proposedDetails);

    setConfirmDialog({
      title: "ยืนยันยื่นคำร้องขอนัดสอบหัวข้อ",
      description: `วันเวลาที่เสนอ: ${formatThaiDateTime24h(
        proposedDatePart,
        proposedTimePart
      )} • สถานที่: ${proposedRoom || "ตามที่อาจารย์นัดหมาย"}`,
      confirmLabel: "ยืนยันส่งคำขอสอบ",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const res = await studentRequestInstructorDefenseAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setSuccessMsg("ยื่นคำร้องขอนัดสอบถึงอาจารย์ประจำวิชาเรียบร้อยแล้ว รอการอนุญาตให้สอบ");
            setShowEditProposal(false);
          }
        });
      },
    });
  };

  const handleApproveDefenseRequest = (g: any) => {
    const def = g.topicDefense;
    const proposedDisplay = def?.proposedDate
      ? new Date(def.proposedDate).toLocaleString("th-TH", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "-";
    setConfirmDialog({
      title: `อนุญาตให้สอบนำเสนอหัวข้อ (${g.projectCode || "กลุ่มโครงงาน"})`,
      description: `ยืนยันอนุมัติตารางสอบตามที่นักศึกษาเสนอขอหรือไม่?\nวันเวลา: ${proposedDisplay} น. • สถานที่: ${def?.room || "-"}`,
      confirmLabel: "ยืนยันอนุญาตให้สอบ",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", g.id);

        startTransition(async () => {
          const res = await instructorApproveDefenseRequestAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else setSuccessMsg("อนุญาตให้สอบเรียบร้อยแล้ว เมื่อถึงเวลาพร้อมสอบสามารถกดปุ่ม 'เริ่มสอบ' ได้ทันที");
        });
      },
    });
  };

  const handlePostponeDefense = (groupId: string, reason: string, isStudentActor = false) => {
    const trimmed = reason.trim();
    if (!isStudentActor && !trimmed) {
      setErrorMsg("กรุณาระบุเหตุผลในการขอเลื่อน/เปลี่ยนเวลาสอบ");
      return;
    }

    setConfirmDialog({
      title: "ยืนยันขอเลื่อน / เปลี่ยนวัน-เวลาสอบ",
      description:
        "ระบบจะคืนคำขอสอบกลับไปให้นักศึกษาเลือกวันและเวลาใหม่ (ยังคงรายชื่ออาจารย์ผู้เชี่ยวชาญเดิมไว้)",
      confirmLabel: "ยืนยันขอเลื่อนเวลา",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", groupId);
        fd.append("reason", trimmed);

        startTransition(async () => {
          const res = await defensePostponeOrRejectScheduleAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setPostponingGroupId(null);
            setPostponeReason("");
            setShowStudentPostponeForm(false);
            setStudentPostponeReason("");
            setSuccessMsg("ส่งคำขอเลื่อนเวลาสอบเรียบร้อยแล้ว นักศึกษาสามารถเลือกวันเวลาใหม่ได้ทันที");
          }
        });
      },
    });
  };

  const handleStartDefenseExam = (g: any) => {
    setConfirmDialog({
      title: `เริ่มการสอบนำเสนอหัวข้อ (${g.projectCode || "กลุ่มโครงงาน"})`,
      description:
        "เมื่อกดเริ่มสอบ สถานะของคณะกรรมการทั้ง 3 ท่าน (อาจารย์ประจำวิชา • ที่ปรึกษา • ผู้เชี่ยวชาญ) จะเปิดช่องส่งความคิดเห็นทันที และสามารถบันทึกผลการสอบได้",
      confirmLabel: "เริ่มสอบทันที",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", g.id);

        startTransition(async () => {
          const res = await instructorStartDefenseExamAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else setSuccessMsg("เปิดห้องสอบเรียบร้อยแล้ว คณะกรรมการทั้ง 3 ท่านสามารถบันทึกความเห็นและประเมินผลได้");
        });
      },
    });
  };

  const handleRevertStartDefense = (g: any) => {
    setConfirmDialog({
      title: `ย้อนสถานะกลับเป็น "รอเริ่มสอบ" (${g.projectCode || "กลุ่มโครงงาน"})`,
      description:
        "ใช้กรณีที่กดเริ่มสอบผิดพลาดหรือต้องพักการสอบชั่วคราว (ความเห็นที่บันทึกไว้แล้วจะยังคงอยู่)",
      confirmLabel: "ย้อนกลับไปรอสอบ",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", g.id);

        startTransition(async () => {
          const res = await instructorRevertStartDefenseAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else setSuccessMsg("ย้อนสถานะกลับเป็น 'อนุญาตสอบแล้ว (รอเริ่มสอบ)' เรียบร้อยแล้ว");
        });
      },
    });
  };

  const handleApproveWithoutDefense = (g: any) => {
    setConfirmDialog({
      title: `อนุมัติผ่านหัวข้อโดยไม่ต้องจัดสอบ (${g.projectCode || "กลุ่มโครงงาน"})`,
      description:
        "ยืนยันอนุมัติให้กลุ่มนี้ผ่านหัวข้อโครงงานทันทีโดยไม่ต้องนัดสอบนำเสนอใช่หรือไม่? ระบบจะปลดล็อกบทที่ 1 และ ทค.2 ให้นักศึกษาทันที",
      confirmLabel: "ยืนยันอนุมัติผ่านเลย",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.append("groupId", g.id);

        startTransition(async () => {
          const res = await instructorApproveWithoutDefenseAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else setSuccessMsg(`อนุมัติผ่านหัวข้อให้กลุ่ม ${g.projectCode} เรียบร้อยแล้ว`);
        });
      },
    });
  };

  const handleSubmitConditionRevision = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const fileInput = fd.get("file") as File | null;
    const hasNewFile = Boolean(fileInput && fileInput.size > 0);
    const hasExistingFile = Boolean(defense?.conditionFile);
    const hasLink = Boolean(conditionLinkInput.trim());

    if (!hasNewFile && !hasExistingFile && !hasLink) {
      setErrorMsg("กรุณาเลือกไฟล์เอกสารฉบับแก้ไขหรือระบุลิงก์ผลงานอย่างน้อย 1 อย่าง");
      return;
    }

    fd.set("groupId", group.id);
    fd.set("note", conditionNoteInput);
    fd.set("conditionLink", conditionLinkInput);

    setConfirmDialog({
      title: "ยืนยันส่งงานฉบับแก้ไขตามเงื่อนไข",
      description: "ต้องการส่งไฟล์/ลิงก์ฉบับแก้ไขให้คณะกรรมการที่ระบุไว้ตรวจรับรองใช่หรือไม่?",
      confirmLabel: "ยืนยันส่งงานแก้เงื่อนไข",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const res = await studentSubmitDefenseConditionAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            setSuccessMsg("ส่งงานฉบับปรับปรุงตามเงื่อนไขเรียบร้อยแล้ว รออาจารย์ตรวจรับรอง");
            setConditionNoteInput("");
          }
        });
      },
    });
  };

  const getRoleConditionDetail = (
    def: any,
    role: "ADVISOR" | "EXPERT" | "INSTRUCTOR"
  ): string => {
    const reviews: any[] = Array.isArray(def?.reviews) ? def.reviews : [];
    const matched = reviews.find((item) => item.role === role);
    if (matched?.conditionDetail?.trim()) {
      return matched.conditionDetail.trim();
    }
    return def?.conditionNote || def?.examNote || "ปรับปรุงตามข้อเสนอแนะของคณะกรรมการ";
  };

  // Compact 1-line Committee Status Strip for Queue Cards
  const renderCommitteeStatusStrip = (
    g: any,
    options?: {
      hideAction?: boolean;
      actionLabel?: string;
      secondaryAction?: boolean;
    }
  ) => {
    const def = g.topicDefense;
    if (
      !def ||
      !["IN_PROGRESS", "CONDITIONAL_PASSED", "REVISION_REQUIRED", "PASSED"].includes(
        def.status || ""
      )
    ) {
      return null;
    }

    const reviews: any[] = Array.isArray(def.reviews) ? def.reviews : [];
    const checkReviewed = (role: "ADVISOR" | "EXPERT" | "INSTRUCTOR", legacyComment?: string | null) => {
      const r = reviews.find((item) => item.role === role);
      return Boolean((r?.comment ?? legacyComment ?? "").trim() || r?.hasCondition);
    };

    const advDone = checkReviewed("ADVISOR", def.advisorExamComment);
    const expDone = checkReviewed("EXPERT", def.expertExamComment);
    const instDone = checkReviewed("INSTRUCTOR", def.instructorExamComment);
    const doneCount = [advDone, expDone, instDone].filter(Boolean).length;

    const defaultLabel =
      def.status === "IN_PROGRESS"
        ? "เข้าห้องประเมิน"
        : def.status === "CONDITIONAL_PASSED"
        ? "เข้าห้องตรวจเงื่อนไข"
        : "ดูผลประเมิน";

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
          <span className="font-semibold text-slate-700 flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5 text-primary" />
            <span>ความเห็นกรรมการ ({doneCount}/3):</span>
          </span>
          <span className={advDone ? "text-emerald-700 font-semibold" : "text-slate-400"}>
            ที่ปรึกษา {advDone ? "✓" : "○"}
          </span>
          <span className={expDone ? "text-emerald-700 font-semibold" : "text-slate-400"}>
            ผู้เชี่ยวชาญ {expDone ? "✓" : "○"}
          </span>
          <span className={instDone ? "text-emerald-700 font-semibold" : "text-slate-400"}>
            ประจำวิชา {instDone ? "✓" : "○"}
          </span>
        </div>

        {!options?.hideAction && (
          <Link
            href={`/defense/room/${g.id}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition shrink-0 ${
              options?.secondaryAction
                ? "bg-white border border-slate-300 hover:bg-slate-50 text-slate-700"
                : "bg-primary hover:bg-primary-hover text-white shadow-2xs"
            }`}
          >
            <span>{options?.actionLabel || defaultLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    );
  };

  // Vertical 1-Column Committee Feedback Stream for Student View (handles arbitrary-length comments cleanly)
  const renderStudentCommitteeFeedback = (g: any) => {
    const def = g.topicDefense;
    if (
      !def ||
      !["IN_PROGRESS", "CONDITIONAL_PASSED", "REVISION_REQUIRED", "PASSED"].includes(
        def.status || ""
      )
    ) {
      return null;
    }

    const reviews: any[] = Array.isArray(def.reviews) ? def.reviews : [];
    const getReview = (role: "ADVISOR" | "EXPERT" | "INSTRUCTOR") =>
      reviews.find((r) => r.role === role) || null;

    const entries = [
      {
        role: "ADVISOR" as const,
        roleLabel: "อาจารย์ที่ปรึกษา",
        name: g.advisor?.name || "-",
        review: getReview("ADVISOR"),
        legacyComment: def.advisorExamComment,
      },
      {
        role: "EXPERT" as const,
        roleLabel: "กรรมการผู้เชี่ยวชาญ",
        name: def.expert?.name || "-",
        review: getReview("EXPERT"),
        legacyComment: def.expertExamComment,
      },
      {
        role: "INSTRUCTOR" as const,
        roleLabel: "อาจารย์ประจำวิชา",
        name: g.track?.instructor?.name || "-",
        review: getReview("INSTRUCTOR"),
        legacyComment: def.instructorExamComment,
      },
    ];

    const hasAnyFeedback = entries.some((entry) =>
      Boolean((entry.review?.comment ?? entry.legacyComment ?? "").trim())
    );
    if (!hasAnyFeedback && def.status !== "IN_PROGRESS") {
      return null;
    }

    return (
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <span className="font-bold text-slate-800 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-primary" />
            <span>ความเห็นและข้อเสนอแนะจากคณะกรรมการ</span>
          </span>
          <Link
            href={`/defense/room/${g.id}`}
            className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            <span>เปิดดูในห้องประเมิน</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="divide-y divide-slate-100">
          {entries.map((entry) => {
            const commentText = entry.review?.comment ?? entry.legacyComment ?? "";
            return (
              <div key={entry.role} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    {entry.roleLabel}{" "}
                    <span className="font-medium text-slate-500">({entry.name})</span>
                  </span>
                </div>
                <ExpandableFeedbackText
                  text={commentText}
                  emptyLabel="ยังไม่มีความเห็นเพิ่มเติม"
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Shared helper to render per-member conditional clearance badges
  const renderClearanceProgressBadges = (def: any) => {
    if (def?.status !== "CONDITIONAL_PASSED") return null;
    const { reqAdvisor, reqExpert, reqInstructor } = resolveRequiredClearances(def);
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-bold text-amber-900 mr-1">ผู้ตรวจรับรองงานแก้:</span>
        {reqAdvisor && (
          <span
            className={`px-2 py-0.5 rounded-full font-bold border ${
              def.advisorClearedAt
                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                : "bg-amber-100 text-amber-900 border-amber-300"
            }`}
          >
            ที่ปรึกษา {def.advisorClearedAt ? "✓ ผ่านแล้ว" : "⏳ รอตรวจ"}
          </span>
        )}
        {reqExpert && (
          <span
            className={`px-2 py-0.5 rounded-full font-bold border ${
              def.expertClearedAt
                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                : "bg-amber-100 text-amber-900 border-amber-300"
            }`}
          >
            ผู้เชี่ยวชาญ {def.expertClearedAt ? "✓ ผ่านแล้ว" : "⏳ รอตรวจ"}
          </span>
        )}
        {reqInstructor && (
          <span
            className={`px-2 py-0.5 rounded-full font-bold border ${
              def.instructorClearedAt
                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                : "bg-amber-100 text-amber-900 border-amber-300"
            }`}
          >
            ประจำวิชา {def.instructorClearedAt ? "✓ ผ่านแล้ว" : "⏳ รอตรวจ"}
          </span>
        )}
      </div>
    );
  };

  // Counts for HUB badges
  const topicHubBadgeCount =
    user.role === "ADVISOR"
      ? activeAdvisorAndExpertGroups.length
      : user.role === "INSTRUCTOR" || isAdmin
      ? filterCounts.ACTIVE
      : 0;

  return (
    <div className="space-y-6">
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

      {tk1SigningTarget && (
        <PdfSignerModal
          open={Boolean(tk1SigningTarget)}
          onClose={() => setTk1SigningTarget(null)}
          onSigned={() => {
            setTk1SigningTarget(null);
            setExpandedTk1GroupId(null);
            setSuccessMsg(
              "ประทับลายเซ็นและอนุมัติ ทค.1 (ด่าน 2/3 ประจำวิชา) เรียบร้อยแล้ว เตรียมไฟล์ให้นักศึกษากดส่งต่อหัวหน้าแผนกวิชา"
            );
          }}
          groupId={tk1SigningTarget.groupId}
          groupCode={tk1SigningTarget.groupCode}
          projectTitle={tk1SigningTarget.projectTitle}
          pdfUrl={tk1SigningTarget.pdfUrl}
          stage={tk1SigningTarget.stage}
          signerName={user.name}
          defaultComment={tk1SigningTarget.defaultComment}
        />
      )}

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          {activeStage !== "HUB" && user.role !== "ADVISOR" && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setActiveStage("HUB");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 -ml-3 rounded-full text-xs font-semibold text-primary hover:bg-primary-container/50 mb-1 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้ารวมระบบการสอบ (ทค.1 & ทค.3)</span>
            </button>
          )}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-primary-on-container text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span>
              {user.role === "ADVISOR"
                ? "งานกรรมการสอบและผู้เชี่ยวชาญ (อาจารย์)"
                : "ศูนย์บริหารจัดการการสอบวิชาโครงการ"}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink tracking-tight leading-snug">
            {activeStage === "HUB"
              ? "ระบบการสอบนำเสนอหัวข้อ (ทค.1) และสอบประเมินโครงการ (ทค.3)"
              : activeStage === "TOPIC"
              ? user.role === "ADVISOR"
                ? "คำเชิญผู้เชี่ยวชาญ & ตารางนัดสอบหัวข้อ (ทค.1)"
                : "การอนุมัติแบบ ทค.1 และการสอบนำเสนอหัวข้อโครงงาน"
              : "การยื่นคำร้องแบบ ทค.3 และการสอบประเมินโครงการ (สอบจบ)"}
          </h2>
        </div>

        {/* Direct Stage Switcher for ADVISOR (skips the 2-card HUB) */}
        {user.role === "ADVISOR" && (
          <div className="flex items-center gap-1 p-1 bg-canvas border border-hairline rounded-full text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveStage("TOPIC")}
              className={`px-3.5 py-2 rounded-full transition flex items-center gap-1.5 ${
                activeStage === "TOPIC"
                  ? "bg-surface text-primary shadow-sm ring-1 ring-hairline"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>ทค.1 สอบหัวข้อ ({activeAdvisorAndExpertGroups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveStage("FINAL")}
              className={`px-3.5 py-2 rounded-full transition flex items-center gap-1.5 ${
                activeStage === "FINAL"
                  ? "bg-surface text-primary shadow-sm ring-1 ring-hairline"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>ทค.3 สอบจบ</span>
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-status-danger-bg text-status-danger-fg text-xs sm:text-sm flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-medium">{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-status-success-bg text-status-success-fg text-xs sm:text-sm flex items-center gap-2.5">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span className="font-medium">{successMsg}</span>
        </div>
      )}

      {/* =========================================================================
          HUB VIEW: 2 MAIN CARDS (ทค.1 TOPIC DEFENSE & ทค.3 FINAL DEFENSE)
         ========================================================================= */}
      {activeStage === "HUB" &&
        (() => {
          const isFinalLockedForUser = user.role === "STUDENT" && !isTrackFinalOpen;

          // Live Student Progress for Card 1 (Topic Defense)
          const studentTopicLiveStatus = !group
            ? {
                label: "ยังไม่ได้จัดตั้งกลุ่มโครงงาน",
                tone: "bg-status-neutral-bg text-status-neutral-fg",
                dot: "bg-status-neutral-dot",
              }
            : !group.isLocked
            ? {
                label: group.advisorId
                  ? "รออาจารย์ที่ปรึกษากดยอมรับกลุ่ม (ลำดับ 1/3)"
                  : "รอเลือกอาจารย์ที่ปรึกษาในหน้าจัดการกลุ่ม",
                tone: "bg-status-warning-bg text-status-warning-fg",
                dot: "bg-amber-500",
              }
            : isDefensePassed
            ? {
                label: "ผ่านการสอบนำเสนอหัวข้อเรียบร้อยแล้ว",
                tone: "bg-status-success-bg text-status-success-fg",
                dot: "bg-emerald-500",
              }
            : isConditionalPassed
            ? {
                label: "ผ่านแบบมีเงื่อนไข • รอส่งงานแก้ไขตามเงื่อนไข",
                tone: "bg-status-warning-bg text-status-warning-fg",
                dot: "bg-amber-500",
              }
            : isRevisionOrMissed
            ? {
                label: isMissed
                  ? "ขาดสอบ • รอนัดหมายสอบรอบใหม่"
                  : "ให้ปรับปรุงแก้ไข • รอนัดสอบแก้ตัว",
                tone: "bg-status-danger-bg text-status-danger-fg",
                dot: "bg-rose-500",
              }
            : isInProgress
            ? {
                label: "กำลังดำเนินการสอบนำเสนอหัวข้อ",
                tone: "bg-status-info-bg text-status-info-fg",
                dot: "bg-blue-500 animate-pulse",
              }
            : isScheduled
            ? {
                label: "ยืนยันตารางนัดสอบหัวข้อแล้ว",
                tone: "bg-status-info-bg text-status-info-fg",
                dot: "bg-blue-500",
              }
            : isInstructorRequested
            ? {
                label: "ส่งคำขอนัดสอบแล้ว • รออาจารย์ประจำวิชาอนุมัติ",
                tone: "bg-status-info-bg text-status-info-fg",
                dot: "bg-blue-500",
              }
            : isExpertAccepted
            ? {
                label: "ผู้เชี่ยวชาญตอบรับแล้ว • พร้อมยื่นเสนอวันสอบ",
                tone: "bg-status-info-bg text-status-info-fg",
                dot: "bg-blue-500",
              }
            : isExpertPending
            ? {
                label: "ส่งคำเชิญแล้ว • รอผู้เชี่ยวชาญตอบรับ",
                tone: "bg-status-warning-bg text-status-warning-fg",
                dot: "bg-amber-500",
              }
            : isTk1Approved
            ? {
                label: "ทค.1 อนุมัติครบ 3/3 • พร้อมเชิญผู้เชี่ยวชาญ",
                tone: "bg-status-success-bg text-status-success-fg",
                dot: "bg-emerald-500",
              }
            : isTk1ChangesRequested
            ? {
                label: "แบบ ทค.1 ถูกส่งกลับให้แก้ไข",
                tone: "bg-status-danger-bg text-status-danger-fg",
                dot: "bg-rose-500",
              }
            : isTk1PendingDeptHead
            ? {
                label: "รอหัวหน้าแผนกวิชาลงนาม ทค.1 (ลำดับ 3/3)",
                tone: "bg-status-info-bg text-status-info-fg",
                dot: "bg-blue-500",
              }
            : isTk1PendingInstructor
            ? {
                label: "รออาจารย์ประจำวิชาตรวจ ทค.1 (ลำดับ 2/3)",
                tone: "bg-status-warning-bg text-status-warning-fg",
                dot: "bg-amber-500",
              }
            : {
                label: "รอส่งแบบ ทค.1 เสนอหัวข้อ (ลำดับ 2/3)",
                tone: "bg-primary-container/70 text-primary-on-container",
                dot: "bg-primary",
              };

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {/* CARD 1: ทค.1 TOPIC DEFENSE (Active M3 Elevated Card) */}
              <div className="group bg-surface border border-hairline rounded-3xl p-4 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-200 transition-all duration-200 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-sm shrink-0">
                        <CalendarCheck className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <span className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary-container text-primary-on-container">
                          ระยะที่ 1 • แบบ ทค.1
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-ink mt-1 leading-snug">
                          การสอบนำเสนอหัวข้อโครงงาน
                        </h3>
                      </div>
                    </div>

                    {user.role === "STUDENT" ? (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                          isDefensePassed
                            ? "bg-status-success-bg text-status-success-fg"
                            : isTrackTopicOpen
                            ? "bg-status-success-bg text-status-success-fg"
                            : "bg-status-neutral-bg text-status-neutral-fg"
                        }`}
                      >
                        {isDefensePassed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>ผ่านแล้ว</span>
                          </>
                        ) : isTrackTopicOpen ? (
                          <>
                            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span>เปิดดำเนินการ</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>ปิดชั่วคราว</span>
                          </>
                        )}
                      </span>
                    ) : (
                      topicHubBadgeCount > 0 && (
                        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-status-warning-bg text-status-warning-fg shrink-0">
                          รอดำเนินการ {topicHubBadgeCount} กลุ่ม
                        </span>
                      )
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                    อนุมัติแบบ ทค.1 (3 ลำดับขั้น), เชิญผู้เชี่ยวชาญร่วมสอบ และกำหนดตารางสอบนำเสนอหัวข้อ
                  </p>

                  {/* Live Student Progress Strip */}
                  {user.role === "STUDENT" && (
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl text-xs flex items-center gap-2 ${studentTopicLiveStatus.tone}`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${studentTopicLiveStatus.dot}`}
                      />
                      <span className="font-medium opacity-80 shrink-0">สถานะของคุณ:</span>
                      <strong className="font-semibold truncate">
                        {studentTopicLiveStatus.label}
                      </strong>
                    </div>
                  )}

                  {/* Instructor / Admin Track Open-Close Switch */}
                  {(user.role === "INSTRUCTOR" || isAdmin) && managedTracks.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-canvas/80 border border-hairline space-y-2 text-xs">
                      <span className="font-semibold text-ink-secondary block">
                        สถานะเปิด–ปิดรับคำร้องสอบหัวข้อ (แยกตามสาขา):
                      </span>
                      {managedTracks.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center justify-between gap-2 bg-surface p-2.5 rounded-xl border border-hairline"
                        >
                          <div className="min-w-0">
                            <strong className="text-ink font-semibold">
                              {getProgramLevelLabel(tr.level)} • {tr.majorName}
                            </strong>
                            <span
                              className={`ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                tr.isTopicDefenseOpen
                                  ? "bg-status-success-bg text-status-success-fg"
                                  : "bg-status-neutral-bg text-status-neutral-fg"
                              }`}
                            >
                              {tr.isTopicDefenseOpen ? "เปิดอยู่" : "ปิดอยู่"}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleTrackDefense(tr, "TOPIC", !tr.isTopicDefenseOpen)
                            }
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition shrink-0 ${
                              tr.isTopicDefenseOpen
                                ? "bg-canvas hover:bg-rose-50 text-ink-secondary hover:text-rose-600"
                                : "bg-primary hover:bg-primary-hover text-white"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{tr.isTopicDefenseOpen ? "ปิดรับสอบ" : "เปิดรับสอบ"}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-hairline/70 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveStage("TOPIC")}
                    className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <span>ดำเนินการ</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              </div>

              {/* CARD 2: ทค.3 FINAL DEFENSE (Demoted Tonal Surface when Locked vs Active M3 when Open) */}
              <div
                className={`rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4 transition-all duration-200 ${
                  isFinalLockedForUser
                    ? "bg-slate-50/80 border border-slate-200/80"
                    : "group bg-surface border border-hairline shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:-translate-y-0.5 hover:shadow-md hover:border-emerald-200"
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                          isFinalLockedForUser
                            ? "bg-slate-200/70 text-slate-500"
                            : "bg-primary text-white shadow-sm"
                        }`}
                      >
                        <Award className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                            isFinalLockedForUser
                              ? "bg-slate-200/70 text-slate-500"
                              : "bg-primary-container text-primary-on-container"
                          }`}
                        >
                          ระยะที่ 2 • แบบ ทค.3 & ทค.4
                        </span>
                        <h3
                          className={`text-base sm:text-lg font-bold mt-1 leading-snug ${
                            isFinalLockedForUser ? "text-slate-500" : "text-ink"
                          }`}
                        >
                          การสอบประเมินโครงการ (สอบจบ)
                        </h3>
                      </div>
                    </div>

                    {user.role === "STUDENT" && (
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                          isTrackFinalOpen
                            ? "bg-status-success-bg text-status-success-fg"
                            : "bg-slate-200/70 text-slate-500"
                        }`}
                      >
                        {isTrackFinalOpen ? (
                          <>
                            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span>เปิดรับคำร้อง</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" strokeWidth={2} />
                            <span>รออาจารย์เปิดสอบ</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      isFinalLockedForUser ? "text-slate-500" : "text-ink-secondary"
                    }`}
                  >
                    ยื่นคำร้องขอสอบจบ (แบบ ทค.3), เชิญผู้เชี่ยวชาญรอบสอบจบ และประเมินผลโดยคณะกรรมการ 3 ฝ่าย (ทค.4.1–4.3)
                  </p>

                  {isFinalLockedForUser && (
                    <div className="px-3.5 py-2.5 rounded-2xl bg-slate-200/50 text-slate-500 text-xs flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span>จะปลดล็อกเมื่ออาจารย์ประจำวิชาเปิดรอบสอบประเมินโครงการ</span>
                    </div>
                  )}

                  {/* Instructor / Admin Track Open-Close Switch for Final Defense */}
                  {(user.role === "INSTRUCTOR" || isAdmin) && managedTracks.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-canvas/80 border border-hairline space-y-2 text-xs">
                      <span className="font-semibold text-ink-secondary block">
                        สถานะเปิด–ปิดรับคำร้องสอบจบ ทค.3 (แยกตามสาขา):
                      </span>
                      {managedTracks.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center justify-between gap-2 bg-surface p-2.5 rounded-xl border border-hairline"
                        >
                          <div className="min-w-0">
                            <strong className="text-ink font-semibold">
                              {getProgramLevelLabel(tr.level)} • {tr.majorName}
                            </strong>
                            <span
                              className={`ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                tr.isFinalDefenseOpen
                                  ? "bg-status-success-bg text-status-success-fg"
                                  : "bg-status-neutral-bg text-status-neutral-fg"
                              }`}
                            >
                              {tr.isFinalDefenseOpen ? "เปิดอยู่" : "ปิดอยู่"}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleTrackDefense(tr, "FINAL", !tr.isFinalDefenseOpen)
                            }
                            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 transition shrink-0 ${
                              tr.isFinalDefenseOpen
                                ? "bg-canvas hover:bg-rose-50 text-ink-secondary hover:text-rose-600"
                                : "bg-primary hover:bg-primary-hover text-white"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{tr.isFinalDefenseOpen ? "ปิดรับสอบ" : "เปิดรับสอบ"}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`pt-3 border-t flex items-center justify-end ${
                    isFinalLockedForUser ? "border-slate-200/70" : "border-hairline/70"
                  }`}
                >
                  {isFinalLockedForUser ? (
                    <div
                      aria-disabled="true"
                      className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-full bg-slate-200/60 text-slate-500 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed select-none"
                    >
                      <Lock className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>ยังไม่เปิดรอบสอบ</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveStage("FINAL")}
                      className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-sm transition flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <span>ดำเนินการ</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* =========================================================================
          FINAL DEFENSE STAGE PLACEHOLDER (เชื่อมต่อกับ หมวดที่ 2: ทค.3 & ทค.4.1–4.3)
         ========================================================================= */}
      {activeStage === "FINAL" && (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <Award className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-black text-slate-800">
            ขั้นตอนการสอบประเมินโครงการ (แบบ ทค.3 และ ทค.4.1–4.3)
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            ส่วนการลงนามอิเล็กทรอนิกส์บน PDF สำหรับแบบ ทค.3 และแบบประเมินผลออนไลน์ ทค.4.1–4.3 จะเชื่อมต่อในหมวดที่ 2 ถัดไป โดยสวิตช์เปิด–ปิดการสอบจบของแต่ละสาขาพร้อมใช้งานแล้ว
          </p>
        </div>
      )}

      {/* =========================================================================
          TOPIC DEFENSE STAGE (ทค.1 & การสอบนำเสนอหัวข้อ)
         ========================================================================= */}
      {activeStage === "TOPIC" && (
        <>
          {/* =====================================================================
              1. ADVISOR & EXPERT SMART QUEUE SINGLE-CARD VIEW
             ===================================================================== */}
          {user.role === "ADVISOR" &&
            (() => {
              const checkNeedsMyAction = (g: any) => {
                const def = g.topicDefense;
                const st = def?.status || "WAITING_TK1";
                const isMyAdvisee = g.advisorId === user.id;
                const isMyExpert =
                  def?.expertId === user.id &&
                  def?.expertStatus !== "REJECTED" &&
                  def?.expertStatus !== "NONE";
                const { reqAdvisor, reqExpert } = resolveRequiredClearances(def);
                const needsMyClearance =
                  st === "CONDITIONAL_PASSED" &&
                  ((isMyAdvisee && reqAdvisor && !def?.advisorClearedAt) ||
                    (isMyExpert && reqExpert && !def?.expertClearedAt));
                return (
                  (isMyExpert && def?.expertStatus === "PENDING") ||
                  st === "IN_PROGRESS" ||
                  needsMyClearance
                );
              };

              const checkIsScheduledItem = (g: any) => {
                const st = g.topicDefense?.status || "";
                return st === "SCHEDULED" || st === "IN_PROGRESS";
              };

              // 60-minute conflict detection across SCHEDULED groups for this teacher
              const scheduledItems = activeAdvisorAndExpertGroups.filter(
                (g) => g.topicDefense?.status === "SCHEDULED" && g.topicDefense?.scheduledDate
              );
              const overlapMap: Record<string, string[]> = {};
              for (let i = 0; i < scheduledItems.length; i++) {
                const gi = scheduledItems[i];
                const ti = new Date(gi.topicDefense.scheduledDate).getTime();
                for (let j = i + 1; j < scheduledItems.length; j++) {
                  const gj = scheduledItems[j];
                  const tj = new Date(gj.topicDefense.scheduledDate).getTime();
                  if (Math.abs(ti - tj) < 60 * 60 * 1000) {
                    overlapMap[gi.id] = [
                      ...(overlapMap[gi.id] || []),
                      gj.projectCode || gj.titleTh,
                    ];
                    overlapMap[gj.id] = [
                      ...(overlapMap[gj.id] || []),
                      gi.projectCode || gi.titleTh,
                    ];
                  }
                }
              }

              const hasAdviseeInQueue = activeAdvisorAndExpertGroups.some(
                (g) => g.advisorId === user.id
              );
              const hasExpertInQueue = activeAdvisorAndExpertGroups.some(
                (g) =>
                  g.topicDefense?.expertId === user.id &&
                  g.topicDefense?.expertStatus !== "REJECTED" &&
                  g.topicDefense?.expertStatus !== "NONE"
              );
              const showRoleFilter = hasAdviseeInQueue && hasExpertInQueue;
              const effectiveRoleFilter = showRoleFilter ? advisorRoleFilter : "ALL";

              const roleFiltered = activeAdvisorAndExpertGroups.filter((g) => {
                const def = g.topicDefense;
                const isMyAdvisee = g.advisorId === user.id;
                const isMyExpert =
                  def?.expertId === user.id &&
                  def?.expertStatus !== "REJECTED" &&
                  def?.expertStatus !== "NONE";
                if (effectiveRoleFilter === "ADVISOR") return isMyAdvisee;
                if (effectiveRoleFilter === "EXPERT") return isMyExpert;
                return true;
              });

              const countAll = roleFiltered.length;
              const countAction = roleFiltered.filter(checkNeedsMyAction).length;
              const countSched = roleFiltered.filter(checkIsScheduledItem).length;

              const displayedGroups = roleFiltered
                .filter((g) => {
                  if (advisorStatusFilter === "ACTION") return checkNeedsMyAction(g);
                  if (advisorStatusFilter === "SCHEDULED") return checkIsScheduledItem(g);
                  return true;
                })
                .slice()
                .sort((a, b) => {
                  const pa = checkNeedsMyAction(a)
                    ? 0
                    : checkIsScheduledItem(a)
                    ? 1
                    : 2;
                  const pb = checkNeedsMyAction(b)
                    ? 0
                    : checkIsScheduledItem(b)
                    ? 1
                    : 2;
                  if (pa !== pb) return pa - pb;
                  const da = a.topicDefense?.scheduledDate || a.topicDefense?.proposedDate;
                  const db = b.topicDefense?.scheduledDate || b.topicDefense?.proposedDate;
                  if (da && db) return new Date(da).getTime() - new Date(db).getTime();
                  if (da) return -1;
                  if (db) return 1;
                  return 0;
                });

              return (
                <div className="bg-white border border-slate-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
                  {/* Top Bar + Clean Single-Row Status Tabs */}
                  <div className="flex flex-col gap-3 pb-4 border-b border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                          <CalendarCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-slate-900">
                            คิวสอบหัวข้อที่เกี่ยวข้องกับท่าน ({activeAdvisorAndExpertGroups.length} กลุ่ม)
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            เรียงตามงานด่วนและวันนัดสอบที่ใกล้ถึง • แจ้งเตือนอัตโนมัติหากเวลานัดห่างกันไม่ถึง 60 นาที
                          </p>
                        </div>
                      </div>

                      {/* Compact Role Select (shown ONLY when teacher has BOTH Advisor and Expert groups) */}
                      {showRoleFilter && (
                        <select
                          aria-label="กรองตามบทบาท"
                          value={advisorRoleFilter}
                          onChange={(e) =>
                            setAdvisorRoleFilter(e.target.value as "ALL" | "ADVISOR" | "EXPERT")
                          }
                          className="text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                        >
                          <option value="ALL">บทบาท: ทั้งหมด</option>
                          <option value="ADVISOR">เฉพาะกลุ่มที่เป็นที่ปรึกษา</option>
                          <option value="EXPERT">เฉพาะกลุ่มที่เป็นผู้เชี่ยวชาญ</option>
                        </select>
                      )}
                    </div>

                    {/* Clear Status Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                      {(
                        [
                          { key: "ALL", label: `ทั้งหมด (${countAll})` },
                          { key: "ACTION", label: `รอฉันจัดการ (${countAction})` },
                          { key: "SCHEDULED", label: `ยืนยันวันสอบแล้ว (${countSched})` },
                        ] as const
                      ).map((sf) => (
                        <button
                          key={sf.key}
                          type="button"
                          onClick={() => setAdvisorStatusFilter(sf.key)}
                          className={`px-3.5 py-1.5 rounded-full border transition ${
                            advisorStatusFilter === sf.key
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {sf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {displayedGroups.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      ไม่มีรายการนัดสอบหรือคำเชิญผู้เชี่ยวชาญในตัวกรองที่เลือก
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {displayedGroups.map((g) => {
                        const def = g.topicDefense;
                        const tk1 = def?.tk1Status || "NOT_SUBMITTED";
                        const st = def?.status || "WAITING_TK1";
                        const isMyAdvisee = g.advisorId === user.id;
                        const isMyExpert =
                          def?.expertId === user.id &&
                          def?.expertStatus !== "REJECTED" &&
                          def?.expertStatus !== "NONE";

                        const { reqAdvisor, reqExpert } = resolveRequiredClearances(def);
                        const myAdvNeedsClearance =
                          st === "CONDITIONAL_PASSED" &&
                          isMyAdvisee &&
                          reqAdvisor &&
                          !def?.advisorClearedAt;
                        const myExpNeedsClearance =
                          st === "CONDITIONAL_PASSED" &&
                          isMyExpert &&
                          reqExpert &&
                          !def?.expertClearedAt;
                        const needsMyClearance = myAdvNeedsClearance || myExpNeedsClearance;
                        const myAlreadyCleared =
                          st === "CONDITIONAL_PASSED" &&
                          !needsMyClearance &&
                          ((isMyAdvisee && reqAdvisor && Boolean(def?.advisorClearedAt)) ||
                            (isMyExpert && reqExpert && Boolean(def?.expertClearedAt)));
                        const overlappingPeers = overlapMap[g.id] || [];

                        return (
                          <div
                            key={g.id}
                            className={`p-5 rounded-2xl border transition space-y-4 text-xs ${
                              st === "IN_PROGRESS"
                                ? "border-indigo-400 bg-indigo-50/35 ring-1 ring-indigo-200"
                                : needsMyClearance
                                ? "border-amber-300 bg-amber-50/30"
                                : isMyExpert && def?.expertStatus === "PENDING"
                                ? "border-purple-300 bg-purple-50/30"
                                : overlappingPeers.length > 0
                                ? "border-orange-300 bg-orange-50/20"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            {/* Header Row */}
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono">
                                    {g.projectCode || "NO-CODE"}
                                  </span>
                                  {isMyAdvisee && (
                                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                                      👨‍🏫 ในฐานะ: อาจารย์ที่ปรึกษา
                                    </span>
                                  )}
                                  {isMyExpert && (
                                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                      🎓 ในฐานะ: กรรมการผู้เชี่ยวชาญ (
                                      {def?.expertStatus === "ACCEPTED"
                                        ? "ตอบรับแล้ว ✓"
                                        : "รอตอบรับ ⏳"}
                                      )
                                    </span>
                                  )}
                                  {g.track && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                      {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                                    </span>
                                  )}
                                  {overlappingPeers.length > 0 && (
                                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-900 border border-orange-300">
                                      ⚠️ เวลาห่างไม่ถึง 60 นาทีกับกลุ่ม {overlappingPeers.join(", ")}
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-sm font-black text-slate-900">{g.titleTh}</h4>
                                {g.titleEn && (
                                  <p className="text-[11px] text-slate-500 font-medium">
                                    {g.titleEn}
                                  </p>
                                )}
                              </div>

                              <span
                                className={`text-[11px] font-bold px-3 py-1 rounded-full ${
                                  st === "IN_PROGRESS"
                                    ? "bg-indigo-600 text-white shadow-2xs"
                                    : st === "CONDITIONAL_PASSED"
                                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                                    : st === "SCHEDULED"
                                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                    : st === "INSTRUCTOR_REQUESTED"
                                    ? "bg-indigo-100 text-indigo-800"
                                    : st === "REVISION_REQUIRED" || st === "MISSED"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {st === "IN_PROGRESS"
                                  ? "🎙️ กำลังสอบ (กรุณาส่งความเห็นกรรมการ)"
                                  : st === "CONDITIONAL_PASSED"
                                  ? "⚠️ รอตรวจงานแก้ไขตามเงื่อนไข"
                                  : st === "SCHEDULED"
                                  ? "📅 อนุญาตสอบแล้ว (รอเริ่มสอบ)"
                                  : st === "INSTRUCTOR_REQUESTED"
                                  ? "⏳ ยื่นขอวันสอบแล้ว (รอประจำวิชาอนุญาต)"
                                  : st === "REVISION_REQUIRED"
                                  ? "🔄 รอนัดสอบแก้ตัว"
                                  : st === "MISSED"
                                  ? "⏳ ขาดสอบ / รอนัดใหม่"
                                  : tk1 === "APPROVED"
                                  ? "ทค.1 ผ่านครบ 3/3 • รอนัดสอบ"
                                  : tk1 === "PENDING_DEPT_HEAD"
                                  ? "ทค.1: รอหัวหน้าแผนก (3/3)"
                                  : tk1 === "INSTRUCTOR_APPROVED"
                                  ? "ทค.1: ผ่าน 2/3 (รอนักศึกษาส่ง 3/3)"
                                  : tk1 === "PENDING_INSTRUCTOR"
                                  ? "ทค.1: รอประจำวิชา (2/3)"
                                  : "ทค.1: รอนักศึกษายื่น"}
                              </span>
                            </div>

                            {/* Metadata & Schedule Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600">
                              <div>
                                <strong className="text-slate-700">วันและเวลาสอบ:</strong>{" "}
                                {def?.scheduledDate ? (
                                  <span className="text-emerald-700 font-bold">
                                    {new Date(def.scheduledDate).toLocaleString("th-TH", {
                                      dateStyle: "medium",
                                      timeStyle: "short",
                                    })}
                                  </span>
                                ) : def?.proposedDate ? (
                                  <span className="text-indigo-700 font-semibold">
                                    เสนอขอ:{" "}
                                    {new Date(def.proposedDate).toLocaleString("th-TH", {
                                      dateStyle: "medium",
                                      timeStyle: "short",
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">ยังไม่ได้ระบุวันสอบ</span>
                                )}
                              </div>
                              <div>
                                <strong className="text-slate-700">สถานที่ / ห้องสอบ:</strong>{" "}
                                <span className="font-semibold text-slate-800">
                                  {def?.room || "-"}
                                </span>
                              </div>
                              <div>
                                <strong className="text-slate-700">คณะกรรมการ 3 ท่าน:</strong>{" "}
                                <span>
                                  {g.track?.instructor?.name?.split(" ")[0] || "ประจำวิชา"} •{" "}
                                  {g.advisor?.name?.split(" ")[0] || "-"} •{" "}
                                  {def?.expert?.name?.split(" ")[0] || "รอระบุ"}
                                </span>
                              </div>
                            </div>

                            {/* Notes & All Document Links */}
                            {(def?.tk1Note || def?.expertInviteDetails) && (
                              <div className="text-[11px] text-slate-600 bg-slate-50/70 px-3 py-2 rounded-xl border border-slate-100 space-y-1.5">
                                {def?.tk1Note && (
                                  <div className="space-y-0.5">
                                    <strong className="text-slate-700 block">สาระสำคัญ ทค.1:</strong>
                                    <ExpandableText
                                      text={def.tk1Note}
                                      modalTitle="สาระสำคัญ ทค.1"
                                      maxLines={2}
                                      className="text-[11px] text-slate-600"
                                    />
                                  </div>
                                )}
                                {def?.expertInviteDetails && (
                                  <div className="space-y-0.5 text-purple-900">
                                    <strong className="block">ข้อความเชิญผู้เชี่ยวชาญ:</strong>
                                    <ExpandableText
                                      text={def.expertInviteDetails}
                                      modalTitle="ข้อความเชิญผู้เชี่ยวชาญ"
                                      maxLines={2}
                                      quote
                                      className="text-[11px] text-purple-900"
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                              <span>
                                <strong>สมาชิก:</strong>{" "}
                                {g.members
                                  ?.map((m: any) => m.user?.name)
                                  .filter(Boolean)
                                  .join(", ") || "-"}
                              </span>

                              <div className="flex flex-wrap items-center gap-3">
                                {def?.tk1FileUrl && (
                                  <span className="inline-flex items-center gap-2">
                                    <a
                                      href={def.tk1FileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-bold text-indigo-700 hover:underline inline-flex items-center gap-1"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>เปิดดูไฟล์ ทค.1</span>
                                    </a>
                                    <a
                                      href={`${def.tk1FileUrl}?download=1`}
                                      className="font-bold text-slate-600 hover:text-indigo-700 hover:underline inline-flex items-center gap-0.5"
                                      title="ดาวน์โหลดไฟล์ ทค.1 ฉบับล่าสุด"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>โหลด</span>
                                    </a>
                                  </span>
                                )}
                                {def?.presentationUrl && (
                                  <a
                                    href={def.presentationUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-bold text-purple-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>เปิดดูสไลด์นำเสนอ</span>
                                  </a>
                                )}
                                {def?.presentationLink && /^https?:\/\//i.test(def.presentationLink) && (
                                  <a
                                    href={def.presentationLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>เปิดลิงก์นำเสนอ</span>
                                  </a>
                                )}
                                {def?.conditionFile && (
                                  <a
                                    href={def.conditionFile}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-bold text-amber-800 hover:underline inline-flex items-center gap-1"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>เปิดดูไฟล์ฉบับแก้ไข</span>
                                  </a>
                                )}
                                {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
                                  <a
                                    href={def.conditionLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-bold text-amber-800 hover:underline inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>เปิดลิงก์งานแก้ไข</span>
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* ACTION ZONE A: Expert Pending Invitation */}
                            {isMyExpert && def?.expertStatus === "PENDING" && (
                              <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 space-y-2.5">
                                {rejectingGroupId === g.id ? (
                                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                    <input
                                      type="text"
                                      value={rejectReason}
                                      onChange={(e) => setRejectReason(e.target.value)}
                                      placeholder="ระบุเหตุผลที่ไม่สะดวก..."
                                      className="flex-1 p-2 rounded-xl border border-rose-200 bg-white text-xs"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setRejectingGroupId(null)}
                                        className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold"
                                      >
                                        ยกเลิก
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() =>
                                          handleExpertRespond(def.id, "REJECT", rejectReason)
                                        }
                                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                                      >
                                        ยืนยันปฏิเสธ
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-purple-950">
                                      นักศึกษาเชิญท่านร่วมเป็นกรรมการผู้เชี่ยวชาญสอบหัวข้อ:
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => handleExpertRespond(def.id, "ACCEPT")}
                                        className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center gap-1.5 shadow-2xs"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>ยอมรับคำเชิญ</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => {
                                          setRejectingGroupId(g.id);
                                          setRejectReason("ติดภารกิจทางวิชาการ");
                                        }}
                                        className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold"
                                      >
                                        ไม่สะดวก
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* ACTION ZONE B: Expert Withdraw (before exam starts) OR Committee Postpone when SCHEDULED */}
                            {st === "SCHEDULED" && (
                              <div className="space-y-2 pt-1">
                                {postponingGroupId === g.id ? (
                                  <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
                                    <input
                                      type="text"
                                      value={postponeReason}
                                      onChange={(e) => setPostponeReason(e.target.value)}
                                      placeholder="ระบุเหตุผลที่ยังไม่พร้อม/ขอเลื่อนวันสอบ..."
                                      className="flex-1 p-2 rounded-lg border border-amber-200 bg-white text-xs"
                                    />
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPostponingGroupId(null);
                                          setPostponeReason("");
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold"
                                      >
                                        ปิด
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => handlePostponeDefense(g.id, postponeReason)}
                                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                                      >
                                        ยืนยันขอเลื่อนวันสอบ
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-4">
                                    <button
                                      type="button"
                                      disabled={isPending}
                                      onClick={() => {
                                        setPostponingGroupId(g.id);
                                        setPostponeReason("");
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-bold text-[11px] transition"
                                    >
                                      <Clock className="w-3.5 h-3.5" />
                                      <span>ไม่พร้อม / ขอเลื่อนวัน-เวลาสอบ</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {isMyExpert &&
                              def?.expertStatus === "ACCEPTED" &&
                              st !== "CONDITIONAL_PASSED" &&
                              st !== "IN_PROGRESS" && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  {withdrawingGroupId === g.id ? (
                                    <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200">
                                      <input
                                        type="text"
                                        value={rejectReason}
                                        onChange={(e) => setRejectReason(e.target.value)}
                                        placeholder="ระบุเหตุผลการขอยกเลิก/ถอนตัว..."
                                        className="flex-1 p-2 rounded-lg border border-rose-200 bg-white text-xs"
                                      />
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setWithdrawingGroupId(null)}
                                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold"
                                        >
                                          ปิด
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isPending}
                                          onClick={() =>
                                            handleExpertWithdraw(def.id, rejectReason)
                                          }
                                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
                                        >
                                          ยืนยันถอนตัว
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isPending}
                                      onClick={() => {
                                        setWithdrawingGroupId(g.id);
                                        setRejectReason("ติดภารกิจเร่งด่วน");
                                      }}
                                      className="text-[11px] font-bold text-rose-600 hover:text-rose-800 underline"
                                    >
                                      ขอยกเลิก / ถอนตัวจากการเป็นผู้เชี่ยวชาญกลุ่มนี้
                                    </button>
                                  )}
                                </div>
                              )}

                            {/* ACTION ZONE C: Compact Committee Status Strip + Link to Exam Room */}
                            {(isMyAdvisee ||
                              (isMyExpert && def?.expertStatus === "ACCEPTED")) &&
                              renderCommitteeStatusStrip(g, {
                                actionLabel:
                                  st === "CONDITIONAL_PASSED"
                                    ? needsMyClearance
                                      ? "เข้าห้องตรวจและอนุมัติ"
                                      : "ดูรายละเอียด"
                                    : undefined,
                                secondaryAction:
                                  st === "CONDITIONAL_PASSED" && !needsMyClearance,
                              })}

                            {/* ACTION ZONE D: Conditional Pass Clearance (Scoped strictly to current teacher's own condition) */}
                            {needsMyClearance && (
                              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                                <div className="space-y-1.5">
                                  <strong className="text-amber-950 block">
                                    เงื่อนไขที่ต้องตรวจรับรอง (ในส่วนของคุณ):
                                  </strong>
                                  {myAdvNeedsClearance && (
                                    <div className="text-amber-900 whitespace-pre-wrap line-clamp-3">
                                      {myExpNeedsClearance && (
                                        <span className="font-semibold text-amber-950">
                                          ในฐานะที่ปรึกษา:{" "}
                                        </span>
                                      )}
                                      {getRoleConditionDetail(def, "ADVISOR")}
                                    </div>
                                  )}
                                  {myExpNeedsClearance && (
                                    <div className="text-amber-900 whitespace-pre-wrap line-clamp-3">
                                      {myAdvNeedsClearance && (
                                        <span className="font-semibold text-amber-950">
                                          ในฐานะผู้เชี่ยวชาญ:{" "}
                                        </span>
                                      )}
                                      {getRoleConditionDetail(def, "EXPERT")}
                                    </div>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-amber-200/80 text-[11px]">
                                  {def?.conditionFile && (
                                    <a
                                      href={def.conditionFile}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      <span>เปิดดูไฟล์ฉบับแก้ไขที่ส่งมาแล้ว</span>
                                    </a>
                                  )}
                                  {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
                                    <a
                                      href={def.conditionLink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>เปิดลิงก์งานแก้ไข</span>
                                    </a>
                                  )}
                                  {!def?.conditionFile && !def?.conditionLink && (
                                    <span className="text-amber-800">
                                      ⏳ รอนักศึกษาส่งไฟล์หรือลิงก์ฉบับแก้ไขเข้ามาในระบบ (หรือกดปุ่มด้านบนเพื่อเข้าห้องตรวจ)
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}

                            {myAlreadyCleared && (
                              <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-[11px] flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>คุณตรวจรับรองเงื่อนไขในส่วนของคุณเรียบร้อยแล้ว (รอกรรมการท่านอื่น)</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

          {/* =====================================================================
              2. STUDENT VIEW (นักศึกษา)
             ===================================================================== */}
          {user.role === "STUDENT" && (
            <div className="space-y-6">
              {!group?.advisorId || !group.isLocked ? (
                <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-xs">
                  <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <Lock className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 mb-1">
                    ยังไม่ถึงขั้นตอนยื่นแบบ ทค.1 และสอบเสนอหัวข้อ
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
                    กรุณาจัดตั้งกลุ่มและให้อาจารย์ที่ปรึกษากดยืนยันตอบรับในระบบก่อน จึงจะสามารถยื่นขออนุมัติแบบ ทค.1 และนัดสอบหัวข้อได้
                  </p>
                  <Link
                    href="/group"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-primary hover:bg-primary-hover shadow-xs transition"
                  >
                    <span>ไปยังหน้าจัดกลุ่มและเลือกที่ปรึกษา</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* STAGE 1: ทค.1 3-APPROVER GATE */}
                  <div
                    className={`rounded-3xl p-5 md:p-6 border shadow-xs space-y-5 ${
                      isTk1Approved
                        ? "bg-emerald-50/40 border-emerald-200"
                        : isTk1ChangesRequested
                        ? "bg-rose-50/40 border-rose-200"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-base sm:text-lg font-bold text-ink">
                        ส่วนที่ 1 : การอนุมัติแบบเสนอหัวข้อ (ทค.1)
                      </h3>

                      {isTk1Approved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <span>อนุมัติครบ 3 ท่าน</span>
                        </span>
                      ) : isTk1PendingDeptHead ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                          <span className="w-2 h-2 rounded-full bg-violet-500 shrink-0" />
                          <span>รอหัวหน้าแผนกวิชาลงนาม</span>
                        </span>
                      ) : isTk1InstructorApproved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                          <span>รอส่งให้หัวหน้าแผนกวิชา</span>
                        </span>
                      ) : isTk1PendingInstructor ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                          <span>รออาจารย์ประจำวิชาตรวจสอบ</span>
                        </span>
                      ) : isTk1ChangesRequested ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                          <span>ถูกส่งกลับแก้ไข</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                          <span>รอส่งให้อาจารย์ประจำวิชา</span>
                        </span>
                      )}
                    </div>

                    {(() => {
                      const step2State: "done" | "changes" | "pending" | "active" =
                        isTk1PassedInstructor
                          ? "done"
                          : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                          ? "changes"
                          : isTk1PendingInstructor
                          ? "pending"
                          : "active";

                      const step3State: "done" | "changes" | "pending" | "active" | "waiting" =
                        isTk1Approved
                          ? "done"
                          : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                          ? "changes"
                          : isTk1PendingDeptHead
                          ? "pending"
                          : isTk1InstructorApproved
                          ? "active"
                          : "waiting";

                      const approverSteps: Array<{
                        num: string;
                        title: string;
                        subtitle: string;
                        state: "done" | "changes" | "pending" | "active" | "waiting";
                      }> = [
                        {
                          num: "1",
                          title: "1. อาจารย์ที่ปรึกษา",
                          subtitle: group.advisor?.name || "-",
                          state: "done",
                        },
                        {
                          num: "2",
                          title: "2. อาจารย์ประจำวิชา",
                          subtitle:
                            step2State === "done"
                              ? group.track?.instructor?.name || "อนุมัติแล้ว"
                              : step2State === "changes"
                              ? "ส่งกลับให้แก้ไข"
                              : step2State === "pending"
                              ? `รอ ${group.track?.instructor?.name || "อาจารย์ประจำวิชา"} ตรวจสอบ`
                              : "แนบไฟล์และกดส่งด้านล่าง",
                          state: step2State,
                        },
                        {
                          num: "3",
                          title: "3. หัวหน้าแผนกวิชา",
                          subtitle:
                            step3State === "done"
                              ? "ลงนามอนุมัติครบถ้วน"
                              : step3State === "changes"
                              ? "ส่งกลับให้แก้ไข"
                              : step3State === "pending"
                              ? "รอหัวหน้าแผนกวิชาลงนาม"
                              : step3State === "active"
                              ? "แนบไฟล์และกดส่งด้านล่าง"
                              : "รออนุมัติลำดับที่ 2",
                          state: step3State,
                        },
                      ];

                      const cardStyles: Record<string, string> = {
                        done: "bg-emerald-50/80 border-emerald-200 text-emerald-950",
                        changes: "bg-rose-50 border-rose-300 text-rose-950",
                        pending: "bg-amber-50/90 border-amber-300 text-amber-950",
                        active: "bg-blue-50 border-blue-400 text-blue-950",
                        waiting: "bg-slate-50/70 border-slate-200/80 text-slate-400",
                      };

                      const badgeStyles: Record<string, string> = {
                        done: "bg-emerald-500 text-white",
                        changes: "bg-rose-500 text-white",
                        pending: "bg-amber-500 text-white",
                        active: "bg-blue-600 text-white",
                        waiting: "bg-slate-200 text-slate-400",
                      };

                      const subStyles: Record<string, string> = {
                        done: "text-emerald-700",
                        changes: "text-rose-700",
                        pending: "text-amber-700",
                        active: "text-blue-700 font-medium",
                        waiting: "text-slate-400",
                      };

                      return (
                        <>
                          {/* Desktop: 3-column tonal cards */}
                          <div className="hidden sm:grid sm:grid-cols-3 gap-3 text-xs">
                            {approverSteps.map((step) => (
                              <div
                                key={step.num}
                                className={`p-3.5 rounded-2xl border flex items-center gap-3 transition ${cardStyles[step.state]}`}
                              >
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold shrink-0 ${badgeStyles[step.state]}`}
                                >
                                  {step.state === "done" ? (
                                    <Check className="w-4 h-4" strokeWidth={2.5} />
                                  ) : (
                                    step.num
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <span className="block font-bold truncate">{step.title}</span>
                                  <span
                                    className={`text-[11px] block truncate ${subStyles[step.state]}`}
                                  >
                                    {step.subtitle}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Mobile: Compact vertical timeline */}
                          <div className="sm:hidden relative space-y-2.5 text-xs py-1">
                            <div
                              aria-hidden="true"
                              className="absolute left-[11px] top-3 bottom-3 w-px bg-hairline"
                            />
                            {approverSteps.map((step) => (
                              <div
                                key={step.num}
                                className="relative flex items-center gap-3 min-w-0"
                              >
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ring-4 ring-white ${badgeStyles[step.state]}`}
                                >
                                  {step.state === "done" ? (
                                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                                  ) : (
                                    step.num
                                  )}
                                </div>
                                <div className="flex-1 min-w-0 flex items-baseline justify-between gap-2">
                                  <span
                                    className={`font-semibold truncate ${
                                      step.state === "waiting"
                                        ? "text-ink-muted"
                                        : step.state === "active"
                                        ? "text-blue-900"
                                        : "text-ink"
                                    }`}
                                  >
                                    {step.title}
                                  </span>
                                  <span
                                    className={`text-[11px] truncate max-w-[46%] text-right ${subStyles[step.state]}`}
                                  >
                                    {step.subtitle}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}

                    {isTk1ChangesRequested && (
                      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                        <strong className="font-bold flex items-center gap-1.5 text-rose-950">
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                          คำร้อง ทค.1 ถูกส่งกลับแก้ไขโดย
                          {tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                            ? "หัวหน้าแผนกวิชา"
                            : "อาจารย์ประจำวิชา"}
                          :
                        </strong>
                        <div className="pl-5">
                          <ExpandableText
                            text={
                              defense?.tk1DeptHeadComment ||
                              defense?.tk1InstructorComment ||
                              "โปรดปรับปรุงเอกสารและยื่นใหม่อีกครั้ง"
                            }
                            modalTitle="ความเห็นประกอบการส่งกลับแก้ไข ทค.1"
                            maxLines={3}
                            className="text-xs text-rose-800"
                          />
                        </div>
                      </div>
                    )}

                    {isTk1PendingInstructor || isTk1PendingDeptHead || isTk1Approved ? (
                      (() => {
                        const canCancelTk1Submission =
                          isTk1PendingInstructor || isTk1PendingDeptHead;

                        return (
                          <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <span className="font-semibold text-ink block">
                                สาระสำคัญที่ยื่นใน ทค.1:
                              </span>
                              <ExpandableText
                                text={
                                  defense?.tk1Note || "ยื่นขออนุมัติหัวข้อโครงงานตามแบบ ทค.1"
                                }
                                modalTitle="สาระสำคัญที่ยื่นใน ทค.1"
                                maxLines={2}
                                className="text-xs text-ink-secondary"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {defense?.tk1FileUrl ? (
                                <>
                                  <a
                                    href={defense.tk1FileUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold hover:bg-emerald-100 transition"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>{defense.tk1FileName || "ทค.1.pdf"}</span>
                                  </a>
                                  <a
                                    href={`${defense.tk1FileUrl}?download=1`}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-canvas border border-hairline text-ink-secondary font-semibold hover:bg-surface-tonal transition"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>ดาวน์โหลด</span>
                                  </a>
                                </>
                              ) : (
                                <span className="text-[11px] text-ink-muted">ไม่ได้แนบไฟล์เอกสาร</span>
                              )}
                              {canCancelTk1Submission && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={handleCancelTk1Submission}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 transition disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>ยกเลิกการส่ง</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <form
                        onSubmit={handleSubmitTk1}
                        className="pt-5 border-t border-hairline space-y-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-ink flex items-center gap-2">
                            <Upload className="w-4 h-4 text-primary shrink-0" />
                            <span>
                              {tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                                ? "แก้ไขและส่งคำร้อง ทค.1 กลับหัวหน้าแผนกวิชา (ลำดับที่ 3/3)"
                                : isTk1InstructorApproved
                                ? "ส่งแบบ ทค.1 ให้หัวหน้าแผนกวิชาลงนาม (ลำดับที่ 3/3)"
                                : isTk1ChangesRequested
                                ? "แก้ไขและยื่นคำร้อง ทค.1 ใหม่"
                                : "ยื่นคำร้องต่ออาจารย์ประจำวิชา (ลำดับที่ 2/3)"}
                            </span>
                          </h4>
                          {isTk1ChangesRequested &&
                            (defense?.tk1FileUrl || defense?.tk1SignedBackupUrl) && (
                              <a
                                href={`${defense.tk1FileUrl || defense.tk1SignedBackupUrl}?download=1`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-canvas hover:bg-surface-tonal border border-hairline font-semibold text-ink-secondary transition"
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" />
                                <span>ดาวน์โหลดฉบับที่ถูกส่งกลับไปแก้ไข</span>
                              </a>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                          <div className="flex flex-col">
                            <label className="block font-semibold text-ink-secondary mb-1.5">
                              แนบไฟล์แบบเสนอหัวข้อ ทค.1 (.pdf){" "}
                              <span className="text-rose-500">*</span>
                            </label>
                            <input
                              ref={tk1FileInputRef}
                              type="file"
                              name="file"
                              accept=".pdf,application/pdf"
                              className="sr-only"
                              onChange={(e) =>
                                handleSelectTk1File(e.target.files?.[0] || null)
                              }
                            />

                            {selectedTk1File ? (
                              <div className="flex-1 min-h-[124px] p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                    <FileText className="w-5 h-5" strokeWidth={1.75} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                                      {selectedTk1File.name}
                                    </p>
                                    <p className="text-[11px] text-emerald-800 mt-0.5">
                                      {formatFileSize(selectedTk1File.size)} • ไฟล์ที่เลือกใหม่
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {selectedTk1PreviewUrl && (
                                    <a
                                      href={selectedTk1PreviewUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-[11px] font-semibold text-primary hover:bg-emerald-50 transition"
                                    >
                                      เปิดดู
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleSelectTk1File(null)}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-ink-secondary hover:text-rose-600 hover:bg-white transition shrink-0"
                                    aria-label="ลบไฟล์ที่เลือก"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ) : usingPreparedTk1 && preparedTk1Url ? (
                              <div className="flex-1 min-h-[124px] p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                    <FileText className="w-5 h-5" strokeWidth={1.75} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-ink truncate">
                                      {defense?.tk1FileName || "ทค.1.pdf"}
                                    </p>
                                    <p className="text-[11px] text-emerald-800 mt-0.5">
                                      {isTk1InstructorApproved
                                        ? "ฉบับที่อาจารย์ประจำวิชาลงนามแล้ว • พร้อมส่งต่อ"
                                        : "ฉบับที่อาจารย์ที่ปรึกษาลงนามแล้ว • พร้อมส่งต่อ"}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                                  <a
                                    href={preparedTk1Url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-[11px] font-semibold text-primary hover:bg-emerald-50 transition"
                                  >
                                    เปิดดู
                                  </a>
                                  <a
                                    href={`${preparedTk1Url}?download=1`}
                                    className="px-2.5 py-1.5 rounded-xl bg-white border border-hairline text-[11px] font-semibold text-ink-secondary hover:bg-canvas inline-flex items-center gap-1 transition"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>ดาวน์โหลด</span>
                                  </a>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => setDismissedPreparedTk1(true)}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-ink-secondary hover:text-rose-600 hover:bg-white transition shrink-0"
                                    aria-label="นำออกเพื่อแนบไฟล์ใหม่"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => tk1FileInputRef.current?.click()}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    tk1FileInputRef.current?.click();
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
                                  handleSelectTk1File(e.dataTransfer.files?.[0] || null);
                                }}
                                className={`flex-1 min-h-[124px] flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                                  isDraggingTk1
                                    ? "border-primary bg-emerald-50/80"
                                    : "border-hairline bg-canvas/50 hover:bg-canvas hover:border-primary/60"
                                }`}
                              >
                                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2">
                                  <UploadCloud className="w-5 h-5" strokeWidth={1.75} />
                                </div>
                                <p className="text-xs font-semibold text-ink">
                                  ลากไฟล์ .pdf มาวาง หรือคลิกเพื่อเลือก
                                </p>
                                <p className="text-[11px] text-ink-muted mt-0.5">
                                  ขนาดไม่เกิน 10 MB
                                </p>
                                {!isTk1ChangesRequested && preparedTk1Url && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDismissedPreparedTk1(false);
                                    }}
                                    className="mt-2 px-3 py-1 rounded-xl bg-white border border-hairline text-[11px] font-semibold text-primary hover:bg-emerald-50 transition"
                                  >
                                    ใช้ไฟล์ฉบับที่อาจารย์ลงนามไว้
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="font-semibold text-ink-secondary">
                                สรุปขอบเขตโครงงาน / คำชี้แจงประกอบ (ไม่บังคับ)
                              </label>
                              <span className="text-[11px] text-ink-muted tabular-nums">
                                {tk1NoteInput.length}/{MAX_COMMENT_LENGTH}
                              </span>
                            </div>
                            <textarea
                              maxLength={MAX_COMMENT_LENGTH}
                              value={tk1NoteInput}
                              onChange={(e) => setTk1NoteInput(e.target.value)}
                              placeholder="เช่น ขออนุมัติหัวข้อโครงงานตามไฟล์แนบ"
                              className="w-full flex-1 min-h-[124px] p-3 rounded-2xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-none"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={isPending || (!selectedTk1File && !usingPreparedTk1)}
                            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-45 text-white font-semibold text-xs shadow-xs transition inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {isTk1InstructorApproved
                                ? "ส่งแบบ ทค.1 ให้หัวหน้าแผนกวิชา"
                                : isTk1ChangesRequested
                                ? "ส่งแก้ไขคำร้อง ทค.1 ใหม่"
                                : "ยื่นขออนุมัติ ทค.1"}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* STAGE 2: TOPIC DEFENSE */}
                  {!isTk1Approved ? (
                    <div className="bg-canvas/70 border border-hairline border-dashed rounded-2xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 text-ink-secondary font-semibold">
                        <Lock className="w-4 h-4 text-ink-muted shrink-0" />
                        <span>ส่วนที่ 2 : การสอบนำเสนอหัวข้อ</span>
                      </div>
                      <span className="text-ink-muted">
                        ปลดล็อกเมื่อแบบ ทค.1 ผ่านอนุมัติครบ 3 ท่าน
                      </span>
                    </div>
                  ) : isDefensePassed ? (
                    <div className="bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md">
                            <CheckCircle2 className="w-7 h-7" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                              ผ่านหัวข้อเรียบร้อยแล้ว
                            </span>
                            <h3 className="text-xl font-black text-slate-800 mt-1">
                              ผ่านการอนุมัติ/สอบนำเสนอหัวข้อแล้ว 🎉
                            </h3>
                          </div>
                        </div>
                      </div>

                      {renderStudentCommitteeFeedback(group)}

                      <div className="flex flex-wrap gap-3">
                        <Link
                          href="/chapters/CH1"
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs"
                        >
                          <FileText className="w-4 h-4" />
                          <span>เริ่มส่งรายงาน เล่มบทที่ 1</span>
                        </Link>
                        <Link
                          href="/tk2"
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-50 shadow-2xs"
                        >
                          <Calendar className="w-4 h-4" />
                          <span>ส่งรายงาน ทค.2 ({totalWeeks} สัปดาห์)</span>
                        </Link>
                      </div>
                    </div>
                  ) : isConditionalPassed ? (
                    <div className="bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 border border-amber-300 rounded-3xl p-6 md:p-8 shadow-xs space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-amber-200/80">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md">
                            <AlertTriangle className="w-7 h-7" />
                          </div>
                          <div>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900">
                              ผ่านแบบมีเงื่อนไข (Conditional Pass)
                            </span>
                            <h3 className="text-xl font-black text-amber-950 mt-1">
                              ผ่านการสอบหัวข้อแบบมีเงื่อนไข ⚠️
                            </h3>
                          </div>
                        </div>
                        {renderClearanceProgressBadges(defense)}
                      </div>

                      {(() => {
                        const clearances = resolveRequiredClearances(defense);
                        const reviews: any[] = Array.isArray(defense?.reviews)
                          ? defense.reviews
                          : [];
                        const getRoleConditionDetail = (roleKey: string) =>
                          reviews.find((r) => r.role === roleKey)?.conditionDetail ||
                          defense?.conditionNote ||
                          defense?.examNote ||
                          "โปรดปรับปรุงเอกสารตามคำแนะนำของคณะกรรมการ";

                        const requiredMembers = [
                          clearances.reqAdvisor
                            ? {
                                key: "advisor",
                                roleLabel: "อาจารย์ที่ปรึกษา",
                                name: group.advisor?.name || "-",
                                conditionDetail: getRoleConditionDetail("ADVISOR"),
                                clearedAt: defense?.advisorClearedAt,
                              }
                            : null,
                          clearances.reqExpert
                            ? {
                                key: "expert",
                                roleLabel: "กรรมการผู้เชี่ยวชาญ",
                                name: defense?.expert?.name || "-",
                                conditionDetail: getRoleConditionDetail("EXPERT"),
                                clearedAt: defense?.expertClearedAt,
                              }
                            : null,
                          clearances.reqInstructor
                            ? {
                                key: "instructor",
                                roleLabel: "อาจารย์ประจำวิชา",
                                name: group.track?.instructor?.name || "-",
                                conditionDetail: getRoleConditionDetail("INSTRUCTOR"),
                                clearedAt: defense?.instructorClearedAt,
                              }
                            : null,
                        ].filter(Boolean) as Array<{
                          key: string;
                          roleLabel: string;
                          name: string;
                          conditionDetail: string;
                          clearedAt?: string | Date | null;
                        }>;

                        return (
                          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-amber-200 space-y-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-amber-950">
                                รายการเงื่อนไขแยกตามอาจารย์ผู้ตรวจรับรอง ({requiredMembers.length} ท่าน):
                              </span>
                              <span className="text-[11px] text-amber-800">
                                ต้องได้รับอนุมัติครบทุกท่านจึงจะปลดล็อกบทที่ 1
                              </span>
                            </div>

                            <div className="divide-y divide-amber-100">
                              {requiredMembers.map((rm) => (
                                <div
                                  key={rm.key}
                                  className="py-3 first:pt-1 last:pb-1 space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <span className="text-[11px] font-semibold text-slate-500">
                                        {rm.roleLabel}:{" "}
                                      </span>
                                      <strong className="text-slate-900">{rm.name}</strong>
                                    </div>
                                    <span
                                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                                        rm.clearedAt
                                          ? "bg-emerald-100 text-emerald-800"
                                          : "bg-amber-100 text-amber-900"
                                      }`}
                                    >
                                      {rm.clearedAt ? "✓ รับรองผ่านแล้ว" : "⏳ รอตรวจรับรอง"}
                                    </span>
                                  </div>
                                  <div className="border-l-4 border-amber-400 bg-amber-50/70 rounded-r-xl p-3">
                                    <ExpandableFeedbackText text={rm.conditionDetail} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {renderStudentCommitteeFeedback(group)}

                      <form
                        onSubmit={handleSubmitConditionRevision}
                        className="bg-white/95 rounded-2xl p-5 border border-amber-200 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-black text-slate-800 flex items-center gap-2">
                            <Upload className="w-4 h-4 text-amber-600" />
                            <span>ส่งเอกสารฉบับปรับปรุงตามเงื่อนไข</span>
                          </h4>
                          <div className="flex flex-wrap items-center gap-3">
                            {defense?.conditionFile && (
                              <a
                                href={defense.conditionFile}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 hover:underline flex items-center gap-1"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>เปิดดูไฟล์ที่อัปโหลดแล้ว</span>
                              </a>
                            )}
                            {defense?.conditionLink &&
                              /^https?:\/\//i.test(defense.conditionLink) && (
                                <a
                                  href={defense.conditionLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 hover:underline flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>เปิดลิงก์งานแก้ไข</span>
                                </a>
                              )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              แนบไฟล์เอกสารฉบับแก้ไข (.pdf หรือ .docx)
                            </label>
                            <input
                              type="file"
                              name="file"
                              accept=".pdf,.docx"
                              className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              หรือวางลิงก์เอกสาร / ผลงานแก้ไข (URL)
                            </label>
                            <input
                              type="url"
                              name="conditionLink"
                              value={conditionLinkInput}
                              onChange={(e) => setConditionLinkInput(e.target.value)}
                              placeholder="https://drive.google.com/... หรือ https://..."
                              className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block font-bold text-slate-700 mb-1">
                              สรุปประเด็นที่ได้ทำการแก้ไข
                            </label>
                            <input
                              type="text"
                              value={conditionNoteInput}
                              onChange={(e) => setConditionNoteInput(e.target.value)}
                              placeholder="เช่น แก้ไขขอบเขตข้อ 3.2 เรียบร้อยแล้ว"
                              className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={isPending}
                            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition"
                          >
                            ส่งงานแก้ไขตามเงื่อนไข
                          </button>
                        </div>
                      </form>
                    </div>
                  ) : !isTrackTopicOpen ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 text-center space-y-2">
                      <Lock className="w-7 h-7 text-slate-400 mx-auto" />
                      <h4 className="text-sm font-black text-slate-800">
                        ขณะนี้อาจารย์ประจำวิชาปิดรับคำร้องการสอบหัวข้อชั่วคราว
                      </h4>
                      <p className="text-xs text-slate-500">
                        แบบ ทค.1 ของกลุ่มท่านอนุมัติครบ 3 ท่านแล้ว กรุณารออาจารย์ประจำวิชาเปิดรอบการสอบ หรืออนุมัติผ่านหัวข้อโดยตรง
                      </p>
                    </div>
                  ) : (
                    <div className="bg-surface border border-hairline rounded-3xl p-4 sm:p-6 md:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5 sm:space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="space-y-1.5">
                        <h3 className="text-base sm:text-lg font-bold text-ink">
                          ส่วนที่ 2 : นัดหมายสอบนำเสนอหัวข้อ
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                          <span
                            className={
                              isExpertAccepted || isScheduled || isInProgress
                                ? "font-semibold text-primary"
                                : "font-semibold text-ink"
                            }
                          >
                            เชิญผู้เชี่ยวชาญ
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            —
                          </span>
                          <span
                            className={
                              isScheduled || isInProgress
                                ? "font-semibold text-primary"
                                : isExpertAccepted
                                ? "font-semibold text-ink"
                                : ""
                            }
                          >
                            เสนอวัน/ห้องสอบ
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            —
                          </span>
                          <span
                            className={
                              isScheduled || isInProgress
                                ? "font-semibold text-primary"
                                : ""
                            }
                          >
                            {isScheduled || isInProgress
                              ? "อนุญาตสอบแล้ว"
                              : "อาจารย์ประจำวิชาอนุญาตสอบ"}
                          </span>
                        </div>
                      </div>

                      {(isRevisionOrMissed || defense?.expertRejectReason) && (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                          <strong className="font-bold block">
                            แจ้งเตือนสถานะการนัดสอบ / ผู้เชี่ยวชาญ:
                          </strong>
                          <p>
                            {defense?.expertRejectReason ||
                              defense?.examNote ||
                              "กรุณาเลือกเชิญอาจารย์ผู้เชี่ยวชาญและยื่นขอนัดสอบใหม่"}
                          </p>
                        </div>
                      )}

                      {/* STEP 1: INVITE OR CHANGE EXPERT (Hidden once schedule is approved/in progress) */}
                      {!isExpertAccepted && !isScheduled && !isInProgress ? (
                        isExpertPending ? (
                          <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div>
                              <span className="text-[11px] text-purple-700 font-bold block">
                                ส่งคำเชิญผู้เชี่ยวชาญแล้ว (รอการตอบรับ)
                              </span>
                              <strong className="text-sm text-purple-950">
                                {defense?.expert?.name || "อาจารย์ผู้เชี่ยวชาญ"}
                              </strong>
                            </div>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={handleCancelOrReinviteExpert}
                              className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold"
                            >
                              ยกเลิก / เปลี่ยนผู้เชี่ยวชาญ
                            </button>
                          </div>
                        ) : (
                          <div className="pt-4 border-t border-hairline space-y-4 text-xs">
                            <div className="space-y-1">
                              <h4 className="text-sm font-bold text-ink flex items-center gap-2">
                                <UserCheck className="w-4 h-4 text-primary shrink-0" />
                                <span>
                                  ขั้นตอนที่ 2.1 : เลือกและเชิญอาจารย์ผู้เชี่ยวชาญร่วมสอบหัวข้อ
                                </span>
                              </h4>
                              <p className="text-ink-muted leading-relaxed">
                                เปิดทำเนียบอาจารย์เพื่อดูความเชี่ยวชาญ ผลงานที่ปรึกษา และส่งคำเชิญร่วมเป็นกรรมการสอบหัวข้อ
                              </p>
                            </div>

                            {/* Conditions Checklist */}
                            <div className="p-3.5 rounded-2xl bg-canvas/70 border border-hairline space-y-1.5 text-[11px] text-ink-secondary">
                              <span className="font-semibold text-ink flex items-center gap-1.5">
                                <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                                เงื่อนไขการเลือกอาจารย์ผู้เชี่ยวชาญ:
                              </span>
                              <ul className="space-y-1 pl-5 list-disc">
                                <li>
                                  ต้องไม่ซ้ำกับ{" "}
                                  <strong className="text-ink">
                                    อาจารย์ที่ปรึกษาของกลุ่มตนเอง ({group.advisor?.name || "-"})
                                  </strong>
                                </li>
                                <li>
                                  ต้องไม่ใช่ <strong className="text-ink">อาจารย์ประจำวิชา</strong>{" "}
                                  (ทั้งระดับ ปวช. และ ปวส. — ระบบคัดกรองออกให้แล้วอัตโนมัติ)
                                </li>
                                <li>
                                  ส่งคำเชิญได้ทีละ 1 ท่าน (หากต้องการเปลี่ยนสามารถกดยกเลิกคำเชิญเดิมก่อนได้)
                                </li>
                              </ul>
                            </div>

                            {/* Flattened Preview Avatars + Action Button */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <div className="flex items-center gap-3">
                                <div className="flex -space-x-2 shrink-0">
                                  {availableExperts.slice(0, 5).map((adv) => (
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
                                  พร้อมรับเชิญ {availableExperts.length} ท่าน
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  setErrorMsg(null);
                                  setInviteExpertTarget(null);
                                  setIsExpertModalOpen(true);
                                }}
                                className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition inline-flex items-center justify-center gap-2"
                              >
                                <Sparkles className="w-4 h-4 shrink-0" />
                                <span>เปิดทำเนียบและเลือกอาจารย์ผู้เชี่ยวชาญ</span>
                              </button>
                            </div>
                          </div>
                        )
                      ) : isExpertAccepted && !isScheduled && !isInProgress ? (
                        <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold">
                              <Check className="w-4 h-4" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold text-emerald-800 uppercase">
                                อาจารย์ผู้เชี่ยวชาญตอบรับแล้ว
                              </span>
                              <strong className="text-emerald-950 text-sm block">
                                {defense?.expert?.name || "-"}
                              </strong>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isPending}
                            onClick={handleCancelOrReinviteExpert}
                            className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-xs"
                          >
                            ยกเลิกคำร้อง / เปลี่ยนผู้เชี่ยวชาญ
                          </button>
                        </div>
                      ) : null}

                      {/* STEP 2: IN_PROGRESS, SCHEDULED, OR REQUEST INSTRUCTOR */}
                      {(isExpertAccepted || isScheduled || isInProgress) && (
                        <div className="space-y-4">
                          {isInProgress || isScheduled ? (
                            (() => {
                              const { dateLabel, timeLabel } = formatThaiExamDateParts(
                                defense?.scheduledDate
                              );
                              const roomLabel = formatExamRoom(defense?.room);
                              const hasValidLink = Boolean(
                                defense?.presentationLink &&
                                  /^https?:\/\//i.test(defense.presentationLink)
                              );
                              const hasSlideFile = Boolean(defense?.presentationUrl);
                              const instructorName =
                                group.track?.instructor?.name || "อาจารย์ประจำวิชา";
                              const advisorName = group.advisor?.name || "อาจารย์ที่ปรึกษา";
                              const expertName =
                                defense?.expert?.name || "อาจารย์ผู้เชี่ยวชาญ";

                              return (
                                <div
                                  className={`bg-surface rounded-3xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)] border ${
                                    isInProgress
                                      ? "border-emerald-300 ring-1 ring-emerald-200/70"
                                      : "border-emerald-200"
                                  }`}
                                >
                                  {/* Tonal Header Band */}
                                  <div className="bg-emerald-50/70 border-b border-emerald-100 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                    <h4 className="text-sm sm:text-base font-bold text-ink">
                                      {isInProgress
                                        ? "กำลังดำเนินการสอบนำเสนอหัวข้อ"
                                        : "กำหนดการสอบนำเสนอหัวข้อ"}
                                    </h4>
                                    <span className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1 rounded-full bg-surface border border-emerald-200/80 text-emerald-800 text-xs font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                                      {isInProgress ? (
                                        <span className="relative flex h-2 w-2 shrink-0">
                                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                                        </span>
                                      ) : (
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                      )}
                                      <span>
                                        {isInProgress
                                          ? "กำลังสอบ • คณะกรรมการกำลังประเมินผล"
                                          : "อนุญาตสอบแล้ว • รอเริ่มสอบ"}
                                      </span>
                                    </span>
                                  </div>

                                  {/* Card Body */}
                                  <div className="p-4 sm:p-6 space-y-5">
                                    {/* Adaptive 2 + 1 Info Grid */}
                                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                      {/* Box 1: Date & Time */}
                                      <div className="rounded-2xl bg-canvas/70 border border-hairline p-3.5 sm:p-4 space-y-1.5">
                                        <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                                          <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                                          <span>วันและเวลาสอบ</span>
                                        </div>
                                        <div className="space-y-0.5 pt-0.5">
                                          <p className="text-sm sm:text-base font-bold text-ink leading-snug">
                                            {dateLabel}
                                          </p>
                                          {timeLabel && (
                                            <p className="text-sm font-semibold text-primary">
                                              {timeLabel}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      {/* Box 2: Room */}
                                      <div className="rounded-2xl bg-canvas/70 border border-hairline p-3.5 sm:p-4 space-y-1.5">
                                        <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                                          <DoorOpen className="w-3.5 h-3.5 text-primary shrink-0" />
                                          <span>ห้องสอบ</span>
                                        </div>
                                        <p className="text-sm sm:text-base font-bold text-ink pt-0.5 leading-snug">
                                          {roomLabel}
                                        </p>
                                      </div>

                                      {/* Box 3: Committee (3 members) */}
                                      <div className="col-span-2 lg:col-span-1 rounded-2xl bg-canvas/70 border border-hairline p-3.5 sm:p-4 space-y-2">
                                        <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                                          <Users className="w-3.5 h-3.5 text-primary shrink-0" />
                                          <span>กรรมการ (3 ท่าน)</span>
                                        </div>
                                        <ul className="space-y-1.5 text-xs sm:text-[13px] text-ink">
                                          <li className="flex items-start gap-2">
                                            <span
                                              aria-hidden="true"
                                              className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0"
                                            />
                                            <span className="font-medium leading-snug">
                                              {instructorName}
                                            </span>
                                          </li>
                                          <li className="flex items-start gap-2">
                                            <span
                                              aria-hidden="true"
                                              className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0"
                                            />
                                            <span className="font-medium leading-snug">
                                              {advisorName}
                                            </span>
                                          </li>
                                          <li className="flex items-start gap-2">
                                            <span
                                              aria-hidden="true"
                                              className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"
                                            />
                                            <span className="font-medium leading-snug flex flex-wrap items-center gap-1.5">
                                              <span>{expertName}</span>
                                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-semibold px-1.5 py-0.5 rounded-md">
                                                ผู้เชี่ยวชาญ
                                              </span>
                                            </span>
                                          </li>
                                        </ul>
                                      </div>
                                    </div>

                                    {/* Action Footer */}
                                    {(hasValidLink || hasSlideFile || isScheduled) && (
                                      <div className="pt-4 border-t border-hairline/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                          {hasValidLink && (
                                            <a
                                              href={defense.presentationLink}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs transition"
                                            >
                                              <ExternalLink className="w-4 h-4 shrink-0" />
                                              <span>เปิดลิงก์สไลด์นำเสนอ</span>
                                            </a>
                                          )}
                                          {hasSlideFile && (
                                            <a
                                              href={defense.presentationUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                              className={
                                                hasValidLink
                                                  ? "w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-full bg-surface border border-hairline hover:bg-canvas text-ink font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition"
                                                  : "w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-xs transition"
                                              }
                                            >
                                              <FileText className="w-4 h-4 shrink-0" />
                                              <span>เปิดดูไฟล์สไลด์</span>
                                            </a>
                                          )}
                                        </div>

                                        {isScheduled && (
                                          <button
                                            type="button"
                                            disabled={isPending}
                                            onClick={() => setShowStudentPostponeForm(true)}
                                            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold text-ink-secondary hover:text-amber-800 hover:bg-amber-50/80 sm:border sm:border-hairline sm:hover:border-amber-200 inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                                          >
                                            <Clock className="w-3.5 h-3.5 shrink-0" />
                                            <span>ขอเลื่อนวัน-เวลาสอบ</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })()
                          ) : isInstructorRequested && !showEditProposal ? (
                            <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-5 space-y-3 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-200">
                                <span className="text-indigo-900 font-bold flex items-center gap-2">
                                  <Clock className="w-4 h-4 text-indigo-600" />
                                  ยื่นคำร้องขอนัดสอบถึงอาจารย์ประจำวิชาแล้ว (รออนุญาตสอบ)
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setProposedDatePart(
                                        toLocalDatePart(defense?.proposedDate)
                                      );
                                      setProposedTimePart(
                                        toLocalTimePart(defense?.proposedDate)
                                      );
                                      setProposedRoom(defense?.room || "");
                                      setProposedLink(defense?.presentationLink || "");
                                      setProposedDetails(defense?.instructorRequestDetails || "");
                                      setShowEditProposal(true);
                                    }}
                                    className="font-bold text-indigo-600 hover:underline flex items-center gap-1"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>แก้ไขข้อมูลที่ขอ</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() =>
                                      handlePostponeDefense(
                                        group.id,
                                        "นักศึกษายกเลิกคำขอวันสอบเพื่อเลือกเวลาใหม่",
                                        true
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold"
                                  >
                                    ยกเลิกคำขอเวลา
                                  </button>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                                <div>
                                  <span className="text-slate-400 block">วันเวลาที่เสนอ:</span>
                                  <strong className="text-indigo-950">
                                    {defense?.proposedDate
                                      ? new Date(defense.proposedDate).toLocaleString("th-TH")
                                      : "-"}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-slate-400 block">สถานที่ / ห้องสอบ:</span>
                                  <strong>{defense?.room || "-"}</strong>
                                </div>
                                {(defense?.presentationUrl || defense?.presentationLink) && (
                                  <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                                    {defense?.presentationUrl && (
                                      <a
                                        href={defense.presentationUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:underline"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>เปิดดูไฟล์สไลด์ที่แนบไว้</span>
                                      </a>
                                    )}
                                    {defense?.presentationLink &&
                                      /^https?:\/\//i.test(defense.presentationLink) && (
                                        <a
                                          href={defense.presentationLink}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1.5 font-bold text-blue-700 hover:underline"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                          <span>เปิดลิงก์นำเสนอที่แนบไว้</span>
                                        </a>
                                      )}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <form
                              onSubmit={handleRequestInstructorDefense}
                              className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <h4 className="font-black text-slate-800">
                                  ขั้นตอนที่ 2: เสนอวัน-เวลาสอบและแนบสไลด์ให้อาจารย์ประจำวิชาอนุญาตสอบ
                                </h4>
                                {showEditProposal && (
                                  <button
                                    type="button"
                                    onClick={() => setShowEditProposal(false)}
                                    className="font-bold text-slate-500 hover:text-slate-700"
                                  >
                                    ยกเลิกแก้ไข
                                  </button>
                                )}
                              </div>

                              {/* Privacy-safe committee busy slots (enforced ±60 minutes on server) */}
                              {committeeBusySlots.length > 0 ? (
                                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 text-[11px] text-amber-950">
                                  <span className="font-bold flex items-center gap-1.5 text-amber-900">
                                    <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                    ช่วงเวลาที่กรรมการทั้ง 3 ท่านติดคิวสอบอยู่แล้ว (กรุณาเลือกห่างอย่างน้อย ±60 นาที):
                                  </span>
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {committeeBusySlots.map((slot, idx) => (
                                      <span
                                        key={`${slot.scheduledDate}_${idx}`}
                                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 font-semibold"
                                      >
                                        {new Date(slot.scheduledDate).toLocaleString("th-TH", {
                                          day: "numeric",
                                          month: "short",
                                          year: "2-digit",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}{" "}
                                        น. • ติดคิว{slot.roleLabels.join(", ")}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>
                                    กรรมการทั้ง 3 ท่านยังไม่มีคิวสอบที่ยืนยันแล้วในช่วงนี้ (เลือกวันเวลาที่สะดวกในอนาคตได้เลย)
                                  </span>
                                </div>
                              )}

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block font-bold text-slate-700 mb-1">
                                    วันที่และเวลาที่เสนอ (ระบบ 24 ชม.) *
                                  </label>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="date"
                                      value={proposedDatePart}
                                      min={toLocalDatePart(new Date())}
                                      onChange={(e) => setProposedDatePart(e.target.value)}
                                      required
                                      aria-label="วันที่เสนอขอสอบ"
                                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
                                    />
                                    <Time24Picker
                                      value={proposedTimePart}
                                      onChange={setProposedTimePart}
                                      disabled={isPending}
                                    />
                                  </div>
                                  {proposedDatePart && proposedTimePart && (() => {
                                    const dt = new Date(`${proposedDatePart}T${proposedTimePart}`);
                                    const isPastSelected =
                                      !Number.isNaN(dt.getTime()) &&
                                      dt.getTime() < Date.now() - 5 * 60 * 1000;
                                    return (
                                      <p
                                        className={`mt-1.5 text-[11px] font-semibold ${
                                          isPastSelected ? "text-rose-600" : "text-indigo-700"
                                        }`}
                                      >
                                        {isPastSelected
                                          ? "⚠️ วันและเวลาที่เลือกผ่านมาแล้ว กรุณาเลือกเวลาในอนาคต"
                                          : `📅 ${formatThaiDateTime24h(proposedDatePart, proposedTimePart)}`}
                                      </p>
                                    );
                                  })()}
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-700 mb-1">
                                    ห้องสอบ / สถานที่ *
                                  </label>
                                  <input
                                    type="text"
                                    value={proposedRoom}
                                    onChange={(e) => setProposedRoom(e.target.value)}
                                    required
                                    placeholder="เช่น ห้องปฏิบัติการ 344 หรือ Google Meet"
                                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-700 mb-1">
                                    แนบไฟล์สไลด์ (.pdf / .docx / .pptx)
                                  </label>
                                  <input
                                    type="file"
                                    name="file"
                                    accept=".pdf,.docx,.pptx"
                                    className="w-full p-2 rounded-xl border border-slate-200 bg-white text-[11px]"
                                  />
                                </div>
                                <div>
                                  <label className="font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                                    <span>แนบลิงก์ (ไม่บังคับ)</span>
                                  </label>
                                  <input
                                    type="url"
                                    name="presentationLink"
                                    value={proposedLink}
                                    onChange={(e) => setProposedLink(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="submit"
                                  disabled={isPending}
                                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                                >
                                  ยื่นคำร้องขอนัดสอบ
                                </button>
                              </div>
                            </form>
                          )}

                          {renderStudentCommitteeFeedback(group)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* =====================================================================
              3. INSTRUCTOR & ADMIN VIEW (อาจารย์ประจำวิชา & ผู้ดูแลระบบ)
             ===================================================================== */}
          {(user.role === "INSTRUCTOR" || isAdmin) && (
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-black text-slate-800">
                    จัดการ ทค.1 และการสอบนำเสนอหัวข้อ
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ค่าเริ่มต้นแสดงเฉพาะกลุ่มที่รออาจารย์ประจำวิชาดำเนินการ (ตรวจ ทค.1, อนุญาต/เริ่มสอบ หรือตรวจเงื่อนไขในส่วนของคุณ)
                  </p>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-bold overflow-x-auto no-scrollbar max-w-full">
                  {(
                    [
                      {
                        key: "ACTIVE",
                        label: "งานค้างดำเนินการ",
                        activeCls: "bg-white text-slate-900 shadow-2xs",
                      },
                      {
                        key: "TK1_PENDING",
                        label: "รอตรวจ ทค.1",
                        activeCls: "bg-white text-amber-800 shadow-2xs",
                      },
                      {
                        key: "DEFENSE_QUEUE",
                        label: "พร้อม/รออนุญาตสอบ",
                        activeCls: "bg-white text-indigo-700 shadow-2xs",
                      },
                      {
                        key: "SCHEDULED",
                        label: "รอสอบ / กำลังสอบ",
                        activeCls: "bg-white text-blue-700 shadow-2xs",
                      },
                      {
                        key: "CONDITIONAL",
                        label: "ติดเงื่อนไข",
                        activeCls: "bg-white text-amber-700 shadow-2xs",
                      },
                      {
                        key: "REVISION",
                        label: "สอบแก้ตัว",
                        activeCls: "bg-white text-rose-700 shadow-2xs",
                      },
                      {
                        key: "PASSED",
                        label: "ผ่านแล้ว",
                        activeCls: "bg-white text-emerald-700 shadow-2xs",
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveFilter(tab.key)}
                      className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        activeFilter === tab.key
                          ? tab.activeCls
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-700">
                        {filterCounts[tab.key]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredGroups.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  ไม่มีกลุ่มโครงงานในหมวดหมู่นี้
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredGroups.map((g) => {
                    const def = g.topicDefense;
                    const tk1 = def?.tk1Status || "NOT_SUBMITTED";
                    const isGroupTk1Approved = tk1 === "APPROVED";
                    const isPassed = def?.status === "PASSED";
                    const isCond = def?.status === "CONDITIONAL_PASSED";
                    const isRev = def?.status === "REVISION_REQUIRED";
                    const isGroupMissed = def?.status === "MISSED";
                    const isSched = def?.status === "SCHEDULED";
                    const isCardInProgress = def?.status === "IN_PROGRESS";
                    const isReq = def?.status === "INSTRUCTOR_REQUESTED";

                    const showTk1ReviewPanel =
                      tk1 === "PENDING_INSTRUCTOR" || expandedTk1GroupId === g.id;

                    const { reqInstructor } = resolveRequiredClearances(def);
                    const needsMyInstructorClearance =
                      isCond && reqInstructor && !def?.instructorClearedAt;

                    return (
                      <div
                        key={g.id}
                        className={`p-5 rounded-2xl border space-y-4 shadow-2xs text-xs ${
                          isCardInProgress
                            ? "border-indigo-400 bg-indigo-50/30 ring-1 ring-indigo-200"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono">
                                {g.projectCode || "NO-CODE"}
                              </span>
                              {g.track && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                  {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                                </span>
                              )}
                              {!isGroupTk1Approved ? (
                                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                                  {tk1 === "PENDING_INSTRUCTOR"
                                    ? "ทค.1: รอประจำวิชาพิจารณา (2/3)"
                                    : tk1 === "PENDING_DEPT_HEAD"
                                    ? "ทค.1: รอหัวหน้าแผนก (3/3)"
                                    : tk1 === "INSTRUCTOR_APPROVED"
                                    ? "ทค.1: ผ่าน 2/3 (รอนักศึกษาส่ง 3/3)"
                                    : "ทค.1: รอนักศึกษายื่น/แก้ไข"}
                                </span>
                              ) : (
                                <span
                                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                    isPassed
                                      ? "bg-emerald-100 text-emerald-800"
                                      : isCond
                                      ? "bg-amber-100 text-amber-900"
                                      : isCardInProgress
                                      ? "bg-indigo-600 text-white"
                                      : isSched
                                      ? "bg-blue-100 text-blue-800"
                                      : isReq
                                      ? "bg-indigo-100 text-indigo-800"
                                      : isRev || isGroupMissed
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  }`}
                                >
                                  {isPassed
                                    ? "✓ ผ่านสมบูรณ์"
                                    : isCond
                                    ? "⚠️ ผ่านแบบมีเงื่อนไข"
                                    : isCardInProgress
                                    ? "🎙️ กำลังสอบ (อยู่ในห้องสอบ)"
                                    : isSched
                                    ? "📅 อนุญาตสอบแล้ว (รอเริ่มสอบ)"
                                    : isReq
                                    ? "⚡ นักศึกษายื่นขอวันสอบแล้ว"
                                    : isRev
                                    ? "🔄 สอบแก้ตัว"
                                    : isGroupMissed
                                    ? "⏳ ขาดสอบ"
                                    : "ทค.1 ครบ 3/3 • พร้อมดำเนินการสอบ"}
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-black text-slate-900">{g.titleTh}</h4>
                            {g.titleEn && (
                              <p className="text-[11px] text-slate-500">{g.titleEn}</p>
                            )}
                          </div>

                          {/* Instructor Action Buttons (Clean Stage-Specific Actions) */}
                          {isGroupTk1Approved && !isPassed && !isCond && (
                            <div className="flex flex-wrap items-center gap-2">
                              {isCardInProgress ? (
                                <>
                                  <Link
                                    href={`/defense/room/${g.id}`}
                                    className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold shadow-xs inline-flex items-center gap-1.5 transition"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>เข้าห้องประเมินและบันทึกผล</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </Link>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleRevertStartDefense(g)}
                                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>ย้อนกลับไปรอสอบ</span>
                                  </button>
                                </>
                              ) : isSched ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleStartDefenseExam(g)}
                                    className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold shadow-xs flex items-center gap-1.5"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                    <span>เริ่มสอบ</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => {
                                      setPostponingGroupId(g.id);
                                      setPostponeReason("");
                                    }}
                                    className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold flex items-center gap-1"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>ขอเลื่อนวันสอบ</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleApproveWithoutDefense(g)}
                                    className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>ผ่านเลย (ไม่ต้องสอบ)</span>
                                  </button>
                                </>
                              ) : isReq ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleApproveDefenseRequest(g)}
                                    className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold shadow-xs flex items-center gap-1.5"
                                  >
                                    <CalendarCheck className="w-3.5 h-3.5" />
                                    <span>อนุญาตให้สอบ</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => {
                                      setPostponingGroupId(g.id);
                                      setPostponeReason("");
                                    }}
                                    className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold flex items-center gap-1"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>ขอเปลี่ยนเวลา</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isPending}
                                    onClick={() => handleApproveWithoutDefense(g)}
                                    className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>ผ่านเลย (ไม่ต้องสอบ)</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleApproveWithoutDefense(g)}
                                  className="px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>ผ่านเลย (ไม่ต้องสอบ)</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Metadata & Files */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 text-slate-600">
                          <div>
                            <strong className="text-slate-700">ที่ปรึกษา:</strong>{" "}
                            {g.advisor?.name || "-"}
                          </div>
                          <div>
                            <strong className="text-slate-700">ผู้เชี่ยวชาญ:</strong>{" "}
                            {def?.expert?.name ? (
                              <span className="text-purple-800 font-semibold">
                                {def.expert.name} (
                                {def.expertStatus === "ACCEPTED" ? "ตอบรับแล้ว" : "รอตอบรับ"})
                              </span>
                            ) : (
                              <span className="text-slate-400">ยังไม่ระบุ</span>
                            )}
                          </div>
                          <div>
                            <strong className="text-slate-700">กำหนดการสอบ:</strong>{" "}
                            {def?.scheduledDate ? (
                              <span className="text-emerald-700 font-bold">
                                {new Date(def.scheduledDate).toLocaleString("th-TH", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </span>
                            ) : def?.proposedDate ? (
                              <span className="text-indigo-700">
                                เสนอขอ:{" "}
                                {new Date(def.proposedDate).toLocaleString("th-TH", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            สมาชิก:{" "}
                            {g.members
                              ?.map((m: any) => m.user?.name)
                              .filter(Boolean)
                              .join(", ") || "-"}
                          </span>
                          <div className="flex flex-wrap items-center gap-3">
                            {def?.tk1FileUrl && (
                              <span className="inline-flex items-center gap-2">
                                <a
                                  href={def.tk1FileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-bold text-indigo-700 hover:underline flex items-center gap-1"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>เปิดดูไฟล์ ทค.1</span>
                                </a>
                                <a
                                  href={`${def.tk1FileUrl}?download=1`}
                                  className="font-bold text-slate-600 hover:text-indigo-700 hover:underline flex items-center gap-0.5"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>โหลด</span>
                                </a>
                              </span>
                            )}
                            {def?.presentationUrl && (
                              <a
                                href={def.presentationUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-purple-700 hover:underline flex items-center gap-1"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>เปิดดูสไลด์นำเสนอ</span>
                              </a>
                            )}
                            {def?.presentationLink && /^https?:\/\//i.test(def.presentationLink) && (
                              <a
                                href={def.presentationLink}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-blue-700 hover:underline flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>เปิดลิงก์นำเสนอ</span>
                              </a>
                            )}
                            {def?.conditionFile && (
                              <a
                                href={def.conditionFile}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-amber-800 hover:underline flex items-center gap-1"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>เปิดดูไฟล์ฉบับแก้ไข</span>
                              </a>
                            )}
                            {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
                              <a
                                href={def.conditionLink}
                                target="_blank"
                                rel="noreferrer"
                                className="font-bold text-amber-800 hover:underline flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>เปิดลิงก์งานแก้ไข</span>
                              </a>
                            )}
                          </div>
                        </div>

                        {/* TK1 Review Panel */}
                        {showTk1ReviewPanel && (
                          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                            <span className="font-black text-amber-950 block">
                              พิจารณาอนุมัติแบบเสนอหัวข้อ ทค.1 (ด่าน 2/3 อาจารย์ประจำวิชา)
                            </span>
                            <input
                              type="text"
                              value={tk1Comments[g.id] || ""}
                              onChange={(e) =>
                                setTk1Comments((prev) => ({ ...prev, [g.id]: e.target.value }))
                              }
                              placeholder="ความเห็นอาจารย์ประจำวิชา (บังคับกรอกกรณีส่งกลับแก้ไข)..."
                              className="w-full p-2.5 rounded-xl border border-amber-200 bg-white"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleInstructorTk1Decision(g.id, "REQUEST_CHANGES")}
                                className="px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold"
                              >
                                ส่งกลับแก้ไข
                              </button>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleInstructorTk1Decision(g.id, "APPROVE")}
                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5"
                              >
                                {def?.tk1FileUrl?.toLowerCase().endsWith(".pdf") && (
                                  <PenTool className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {def?.tk1FileUrl?.toLowerCase().endsWith(".pdf")
                                    ? "ลงนามและอนุมัติ (ส่งต่อหัวหน้าแผนก)"
                                    : "อนุมัติ (ส่งต่อหัวหน้าแผนก)"}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Committee Status Strip */}
                        {isGroupTk1Approved &&
                          renderCommitteeStatusStrip(g, {
                            hideAction: isCardInProgress,
                            actionLabel: isCond
                              ? needsMyInstructorClearance
                                ? "เข้าห้องตรวจและอนุมัติ"
                                : "ดูรายละเอียดเงื่อนไข"
                              : undefined,
                            secondaryAction: isCond && !needsMyInstructorClearance,
                          })}

                        {/* Conditional Pass Clearance Section (Overview + Instructor's own condition when assigned) */}
                        {isCond && (
                          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {renderClearanceProgressBadges(def)}
                              <span
                                className={`text-[11px] font-semibold ${
                                  def?.conditionFile || def?.conditionLink
                                    ? "text-emerald-700"
                                    : "text-amber-800"
                                }`}
                              >
                                {def?.conditionFile || def?.conditionLink
                                  ? "✓ นักศึกษาส่งฉบับแก้ไขแล้ว"
                                  : "⏳ รอนักศึกษาส่งฉบับแก้ไข"}
                              </span>
                            </div>

                            {needsMyInstructorClearance && (
                              <div className="pt-2.5 border-t border-amber-200/80 space-y-1">
                                <strong className="text-amber-950 block">
                                  เงื่อนไขในส่วนของคุณ (อาจารย์ประจำวิชา):
                                </strong>
                                <p className="text-amber-900 whitespace-pre-wrap line-clamp-3">
                                  {getRoleConditionDetail(def, "INSTRUCTOR")}
                                </p>
                              </div>
                            )}

                            {!needsMyInstructorClearance &&
                              reqInstructor &&
                              def?.instructorClearedAt && (
                                <div className="pt-2 border-t border-amber-200/80 text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    คุณตรวจรับรองเงื่อนไขในส่วนของอาจารย์ประจำวิชาเรียบร้อยแล้ว
                                  </span>
                                </div>
                              )}
                          </div>
                        )}

                        {/* Instructor Postpone / Request Time Change Inline Panel */}
                        {postponingGroupId === g.id && (
                          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <h5 className="font-bold text-amber-950">
                                ขอเลื่อน / เปลี่ยนวัน-เวลาสอบ ({g.projectCode})
                              </h5>
                              <button
                                type="button"
                                onClick={() => {
                                  setPostponingGroupId(null);
                                  setPostponeReason("");
                                }}
                                className="text-slate-400 hover:text-slate-600"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={postponeReason}
                                onChange={(e) => setPostponeReason(e.target.value)}
                                placeholder="ระบุเหตุผล/ช่วงเวลาที่แนะนำให้นักศึกษาเลือกใหม่..."
                                className="flex-1 p-2.5 rounded-xl border border-amber-200 bg-white text-xs"
                              />
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handlePostponeDefense(g.id, postponeReason)}
                                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0"
                              >
                                ยืนยันส่งขอเลื่อนเวลา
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
        </>
      )}

      {/* =====================================================================
          UNIFIED ADAPTIVE DIALOG (Mobile Full-Screen / Desktop Modal):
          1) ทำเนียบอาจารย์ผู้เชี่ยวชาญ  <--Shared Axis Transition-->  2) ส่งคำเชิญผู้เชี่ยวชาญ
         ===================================================================== */}
      {user.role === "STUDENT" && group && isExpertModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-stretch sm:items-center justify-center sm:p-6"
          onClick={() => {
            if (!isPending) {
              setInviteExpertTarget(null);
              setIsExpertModalOpen(false);
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-label={
            inviteExpertTarget
              ? "ยืนยันส่งคำเชิญอาจารย์ผู้เชี่ยวชาญ"
              : "ทำเนียบอาจารย์ผู้เชี่ยวชาญสอบหัวข้อ"
          }
        >
          <div
            className={`bg-surface w-full h-[100dvh] rounded-none border-0 sm:h-auto sm:max-h-[86vh] sm:rounded-3xl sm:border sm:border-hairline shadow-2xl ${
              inviteExpertTarget ? "sm:max-w-xl" : "sm:max-w-4xl"
            } transition-[max-width] duration-200 flex flex-col overflow-hidden animate-in fade-in sm:zoom-in-95 duration-200`}
            onClick={(e) => e.stopPropagation()}
          >
            {inviteExpertTarget ? (
              <div
                key={inviteExpertTarget.id}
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
                        setInviteExpertTarget(null);
                      }}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-canvas transition shrink-0"
                      aria-label="ย้อนกลับไปรายชื่ออาจารย์"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-primary block">
                        ขั้นตอนที่ 2.1 • เชิญกรรมการผู้เชี่ยวชาญสอบหัวข้อ
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-ink truncate">
                        ส่งคำเชิญถึง {inviteExpertTarget.name}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setInviteExpertTarget(null);
                      setIsExpertModalOpen(false);
                    }}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition shrink-0"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Shared-Axis Invite Form + Sticky Footer */}
                <form
                  onSubmit={handleSubmitExpertInvite}
                  className="flex flex-col flex-1 min-h-0"
                >
                  <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                    {errorMsg && (
                      <div className="p-3.5 rounded-2xl bg-status-danger-bg text-status-danger-fg font-medium flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 pb-3 border-b border-hairline/70">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200/70 font-bold text-sm flex items-center justify-center shrink-0">
                        {inviteExpertTarget.name?.charAt(0) || "อ"}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate">
                          {inviteExpertTarget.name}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          {inviteExpertTarget.department || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์"}
                        </p>
                      </div>
                    </div>

                    {inviteExpertTarget.expertise && (
                      <div className="flex flex-wrap gap-1.5">
                        {String(inviteExpertTarget.expertise)
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter(Boolean)
                          .map((tag) => (
                            <span
                              key={tag}
                              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-100"
                            >
                              {tag}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Clear TK1 Summary & Attachment Preview */}
                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                          เอกสารประกอบคำเชิญ (ทค.1 อนุมัติครบ 3 ท่าน)
                        </span>
                        <strong className="text-xs text-ink block truncate mt-0.5">
                          {group.projectCode ? `${group.projectCode} • ` : ""}
                          {group.titleTh}
                        </strong>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/70">
                        <span className="text-[11px] text-emerald-950/80">
                          ระบบจะเปิดสิทธิ์ให้อาจารย์ผู้เชี่ยวชาญเปิดดูไฟล์ ทค.1 ฉบับนี้เพื่อประกอบการพิจารณา
                        </span>
                        {defense?.tk1FileUrl && (
                          <a
                            href={defense.tk1FileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface border border-emerald-200 text-primary font-semibold hover:bg-emerald-50 shrink-0 transition"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{defense.tk1FileName || "เปิดดู ทค.1.pdf"}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="font-semibold text-ink">
                          ข้อความเชิญ / ช่วงเวลาที่สะดวกสอบ (ไม่บังคับ)
                        </label>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {expertInviteDetails.length}/{MAX_COMMENT_LENGTH}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={MAX_COMMENT_LENGTH}
                        value={expertInviteDetails}
                        onChange={(e) => setExpertInviteDetails(e.target.value)}
                        placeholder="เช่น ขอเรียนเชิญร่วมเป็นกรรมการสอบหัวข้อโครงงานครับ สะดวกช่วงบ่ายวันพุธ"
                        className="w-full p-3 rounded-xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                      />
                    </div>
                  </div>

                  {/* Sticky Action Footer */}
                  <div className="px-5 sm:px-6 py-3.5 border-t border-hairline bg-surface flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setInviteExpertTarget(null)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs text-ink-secondary hover:bg-canvas transition"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>ย้อนกลับ</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-5 py-2.5 rounded-xl font-semibold text-xs text-white bg-primary hover:bg-primary-hover disabled:opacity-50 inline-flex items-center gap-1.5 shadow-xs transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPending ? "กำลังส่งคำเชิญ..." : "ยืนยันส่งคำเชิญผู้เชี่ยวชาญ"}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="flex flex-col flex-1 min-h-0 animate-in fade-in slide-in-from-left-3 duration-200">
                {/* Header */}
                <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-hairline flex items-start sm:items-center justify-between gap-4 shrink-0 bg-surface">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-ink">
                      ทำเนียบอาจารย์ผู้เชี่ยวชาญสอบหัวข้อ ({availableExperts.length} ท่านที่เชิญได้)
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      ตรวจสอบความเชี่ยวชาญและประวัติคำปรึกษาก่อนเลือกเชิญร่วมเป็นกรรมการสอบหัวข้อ
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setInviteExpertTarget(null);
                      setIsExpertModalOpen(false);
                    }}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition shrink-0"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Condition Enforcement Notice Banner */}
                <div className="px-5 sm:px-6 py-2.5 bg-amber-50/90 border-b border-amber-200/80 text-[11px] text-amber-900 flex items-center gap-2 shrink-0">
                  <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    <strong>กติกาการเชิญผู้เชี่ยวชาญ:</strong>{" "}
                    ห้ามเลือกอาจารย์ที่ปรึกษาของกลุ่มตนเอง ({group.advisor?.name || "-"}) และระบบได้คัดกรองอาจารย์ประจำวิชาออกแล้วโดยอัตโนมัติ
                  </span>
                </div>

                {(() => {
                  const filteredExperts = teachers.filter((t) => {
                    const q = expertSearch.trim().toLowerCase();
                    const matchesSearch =
                      !q ||
                      String(t.name || "").toLowerCase().includes(q) ||
                      String(t.expertise || "").toLowerCase().includes(q) ||
                      String(t.bio || "").toLowerCase().includes(q) ||
                      String(t.department || "").toLowerCase().includes(q);

                    const matchesTag =
                      selectedExpertTag === "ALL" ||
                      String(t.expertise || "")
                        .split(",")
                        .map((tag) => tag.trim())
                        .includes(selectedExpertTag);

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
                      {/* Pinned Search & YouTube-Style Category Chip Filter */}
                      <div className="px-5 sm:px-6 py-3 border-b border-hairline bg-surface space-y-2.5 shrink-0">
                        <div className="relative">
                          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={expertSearch}
                            onChange={(e) => setExpertSearch(e.target.value)}
                            placeholder="ค้นหาชื่ออาจารย์, ความเชี่ยวชาญ (AI, Web, IoT, Network, Game)..."
                            className="w-full min-h-[42px] text-sm pl-10 pr-9 py-2 rounded-xl bg-canvas/80 focus:bg-surface border border-hairline text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition"
                          />
                          {expertSearch && (
                            <button
                              type="button"
                              onClick={() => setExpertSearch("")}
                              aria-label="ล้างคำค้นหา"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ink-muted hover:text-ink"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {allExpertTags.length > 0 && (
                          <div className="relative">
                            <div
                              ref={expertChipsScrollRef}
                              onScroll={updateExpertChipScrollButtons}
                              onMouseDown={(e) => {
                                const el = expertChipsScrollRef.current;
                                if (!el || el.scrollWidth <= el.clientWidth) return;
                                expertChipDragRef.current = {
                                  active: true,
                                  startX: e.pageX,
                                  startScrollLeft: el.scrollLeft,
                                  dragged: false,
                                };
                                setIsDraggingExpertChips(true);
                              }}
                              onMouseMove={(e) => {
                                const drag = expertChipDragRef.current;
                                const el = expertChipsScrollRef.current;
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
                                expertChipDragRef.current.active = false;
                                setIsDraggingExpertChips(false);
                              }}
                              onMouseLeave={() => {
                                expertChipDragRef.current.active = false;
                                expertChipDragRef.current.dragged = false;
                                setIsDraggingExpertChips(false);
                              }}
                              onClickCapture={(e) => {
                                if (expertChipDragRef.current.dragged) {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  expertChipDragRef.current.dragged = false;
                                }
                              }}
                              className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 select-none ${
                                canScrollExpertChipsLeft ? "pl-8 sm:pl-9" : ""
                              } ${canScrollExpertChipsRight ? "pr-8 sm:pr-9" : ""} ${
                                isDraggingExpertChips ? "cursor-grabbing" : "sm:cursor-grab"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedExpertTag("ALL")}
                                className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 transition ${
                                  selectedExpertTag === "ALL"
                                    ? "bg-primary text-white"
                                    : "bg-canvas text-ink-secondary hover:bg-surface-tonal"
                                }`}
                              >
                                ทั้งหมด ({teachers.length})
                              </button>
                              {allExpertTags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => setSelectedExpertTag(tag)}
                                  className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 transition ${
                                    selectedExpertTag === tag
                                      ? "bg-primary text-white"
                                      : "bg-canvas text-ink-secondary hover:bg-surface-tonal"
                                  }`}
                                >
                                  {tag}
                                </button>
                              ))}
                            </div>

                            {canScrollExpertChipsLeft && (
                              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pr-5 bg-gradient-to-r from-surface via-surface/90 to-transparent">
                                <button
                                  type="button"
                                  onClick={() => scrollExpertChipsBy(-220)}
                                  aria-label="เลื่อนหมวดหมู่ไปทางซ้าย"
                                  className="pointer-events-auto hidden sm:flex w-7 h-7 rounded-full bg-surface border border-hairline shadow-xs items-center justify-center text-ink-secondary hover:text-ink hover:bg-canvas transition"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                              </div>
                            )}

                            {canScrollExpertChipsRight && (
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pl-5 bg-gradient-to-l from-surface via-surface/90 to-transparent">
                                <button
                                  type="button"
                                  onClick={() => scrollExpertChipsBy(220)}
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

                      {/* Scrollable Expert Profile Cards */}
                      <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-canvas/50">
                        {filteredExperts.length === 0 ? (
                          <div className="p-10 text-center text-sm text-ink-muted bg-surface rounded-3xl border border-hairline">
                            ไม่พบอาจารย์ผู้เชี่ยวชาญที่ตรงกับคำค้นหา
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredExperts.map((t) => {
                              const queueCount = expertActiveQueueCounts[t.id] ?? 0;
                              const isOwnAdvisor = t.id === group.advisorId;
                              const isPendingThisExpert =
                                isExpertPending && defense?.expertId === t.id;
                              const tags = String(t.expertise || "")
                                .split(",")
                                .map((tag) => tag.trim())
                                .filter(Boolean);

                              return (
                                <div
                                  key={t.id}
                                  className={`p-5 rounded-3xl border bg-surface flex flex-col justify-between gap-4 transition-all duration-200 ${
                                    isOwnAdvisor
                                      ? "border-hairline opacity-75 bg-canvas/70"
                                      : isPendingThisExpert
                                      ? "border-primary ring-2 ring-primary/15"
                                      : "border-hairline hover:border-emerald-200 hover:-translate-y-0.5 hover:shadow-md shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                                  }`}
                                >
                                  <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div
                                          className={`w-11 h-11 rounded-2xl font-bold text-sm flex items-center justify-center shrink-0 ${
                                            isOwnAdvisor
                                              ? "bg-slate-200 text-slate-500"
                                              : "bg-emerald-100 text-emerald-800 border border-emerald-200/70"
                                          }`}
                                        >
                                          {t.name?.charAt(0) || "อ"}
                                        </div>
                                        <div className="min-w-0">
                                          <h4 className="text-sm font-bold text-ink truncate">
                                            {t.name}
                                          </h4>
                                          <p className="text-xs text-ink-muted truncate">
                                            {t.department || "แผนกวิชาเทคโนโลยีคอมพิวเตอร์"}
                                          </p>
                                          {t.email && (
                                            <p className="text-[11px] text-ink-secondary truncate">
                                              {t.email}
                                            </p>
                                          )}
                                        </div>
                                      </div>

                                      <span
                                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                                          queueCount > 0
                                            ? "bg-amber-100 text-amber-900"
                                            : "bg-emerald-50 text-emerald-800"
                                        }`}
                                      >
                                        คิวสอบ {queueCount} นัด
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
                                        ความเชี่ยวชาญ & แนวทางโครงงานที่ถนัด
                                      </span>
                                      <p className="whitespace-pre-wrap leading-relaxed">
                                        {t.bio
                                          ? renderBioWithLinks(t.bio)
                                          : "พร้อมร่วมเป็นกรรมการผู้เชี่ยวชาญสอบประเมินหัวข้อโครงงานนักศึกษา"}
                                      </p>
                                    </div>
                                  </div>

                                  {/* Context-Aware Action Footer */}
                                  <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                                    {isOwnAdvisor ? (
                                      <button
                                        type="button"
                                        disabled
                                        className="w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 cursor-not-allowed flex items-center justify-center gap-1.5"
                                      >
                                        <Lock className="w-3.5 h-3.5" />
                                        <span>อาจารย์ที่ปรึกษาของกลุ่มคุณ (เลือกซ้ำไม่ได้)</span>
                                      </button>
                                    ) : isPendingThisExpert ? (
                                      <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1.5">
                                        <Clock className="w-4 h-4" />
                                        <span>ส่งคำเชิญแล้ว (รออาจารย์ตอบรับ)</span>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isPending || isExpertPending}
                                        onClick={() => {
                                          setErrorMsg(null);
                                          setInviteExpertTarget(t);
                                        }}
                                        className="w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-white bg-primary hover:bg-primary-hover disabled:opacity-40 transition flex items-center justify-center gap-1.5"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>
                                          {isExpertPending
                                            ? "มีคำเชิญค้างอยู่ (ยกเลิกคำเชิญเดิมก่อน)"
                                            : `เชิญ ${t.name.split(" ")[0]} เป็นผู้เชี่ยวชาญ`}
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

      {/* =====================================================================
          ADAPTIVE MODAL (PC) / BOTTOM SHEET (Mobile): ขอเลื่อนวัน-เวลาสอบ
         ===================================================================== */}
      {user.role === "STUDENT" && group && showStudentPostponeForm && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-6"
          onClick={() => {
            if (!isPending) {
              setShowStudentPostponeForm(false);
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-postpone-dialog-title"
        >
          <div
            className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border-t sm:border border-hairline shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Bottom Sheet Drag Handle */}
            <div className="sm:hidden flex justify-center pt-3 pb-1">
              <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            </div>

            {/* Header */}
            <div className="px-5 sm:px-6 pt-3 pb-4 sm:py-4 border-b border-hairline flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="student-postpone-dialog-title"
                    className="text-base font-bold text-ink"
                  >
                    ขอเลื่อนวัน-เวลาสอบ
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    ระบบจะคืนคำขอให้เลือกวันและห้องสอบใหม่ โดยยังคงรายชื่ออาจารย์ผู้เชี่ยวชาญเดิมไว้
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isPending}
                onClick={() => setShowStudentPostponeForm(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-tonal transition shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="student-postpone-reason"
                  className="text-xs font-semibold text-ink"
                >
                  เหตุผลในการขอเลื่อนวันสอบ (ไม่บังคับ)
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {studentPostponeReason.length}/{MAX_COMMENT_LENGTH}
                </span>
              </div>
              <textarea
                id="student-postpone-reason"
                rows={3}
                maxLength={MAX_COMMENT_LENGTH}
                value={studentPostponeReason}
                onChange={(e) => setStudentPostponeReason(e.target.value)}
                placeholder="เช่น ติดภารกิจฝึกงานหรือขอปรับช่วงเวลาสอบใหม่..."
                className="w-full p-3 rounded-2xl border border-hairline bg-canvas/50 focus:bg-surface text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-400 resize-none"
              />
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-hairline bg-canvas/40 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  setShowStudentPostponeForm(false);
                  setStudentPostponeReason("");
                }}
                className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-full bg-surface border border-hairline hover:bg-surface-tonal text-ink-secondary font-semibold text-xs transition"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  handlePostponeDefense(group.id, studentPostponeReason, true)
                }
                className="w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition"
              >
                ยืนยันขอเลื่อนวันสอบ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
