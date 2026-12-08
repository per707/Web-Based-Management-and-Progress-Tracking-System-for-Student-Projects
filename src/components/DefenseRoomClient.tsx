"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  saveCommitteeDefenseCommentAction,
  instructorRecordTopicDefenseAction,
  committeeClearDefenseConditionAction,
  instructorRevertStartDefenseAction,
} from "@/actions/groupAndDefenseActions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PdfDocumentViewer } from "@/components/PdfDocumentViewer";
import { getProgramLevelLabel } from "@/lib/permissions";
import { MAX_COMMENT_LENGTH } from "@/lib/textLimits";
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  MessageSquare,
  Pencil,
  RotateCcw,
  Save,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  X,
  Eye,
  Award,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

type CommitteeRole = "ADVISOR" | "EXPERT" | "INSTRUCTOR";
type RoomTab = "MY_EVAL" | "ALL_REVIEWS" | "GRADE";

interface DocItem {
  id: string;
  label: string;
  url: string;
  filename?: string | null;
}

interface DefenseRoomClientProps {
  user: { id: string; name: string; role: string };
  group: any;
  myRoleSlot: CommitteeRole | null;
  canGrade: boolean;
  canReviewRoles: {
    advisor: boolean;
    expert: boolean;
    instructor: boolean;
  };
}

function ExpandableLongText({
  text,
  emptyLabel = "ยังไม่มีข้อความ",
}: {
  text?: string | null;
  emptyLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const content = (text || "").trim();

  if (!content) {
    return <span className="text-ink-muted italic">{emptyLabel}</span>;
  }

  const isLong = content.length > 220 || content.split("\n").length > 4;

  return (
    <div className="space-y-1.5 min-w-0">
      <p
        className={`text-ink-secondary whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed ${!expanded && isLong ? "line-clamp-4" : ""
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

export function DefenseRoomClient({
  user,
  group,
  myRoleSlot,
  canGrade,
  canReviewRoles,
}: DefenseRoomClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description?: React.ReactNode;
    confirmLabel?: string;
    variant?: "primary" | "warning" | "danger";
    onConfirm: () => void;
  } | null>(null);

  const def = group.topicDefense;
  const defenseStatus: string = def?.status || "WAITING_TK1";
  const isExamActive = defenseStatus === "IN_PROGRESS";
  const isConditional = defenseStatus === "CONDITIONAL_PASSED";
  const isPassed = defenseStatus === "PASSED";
  const isRevision = defenseStatus === "REVISION_REQUIRED";
  const canEvaluate = myRoleSlot !== null && isExamActive;

  // Build available previewable documents
  const docs: DocItem[] = [];
  if (def?.tk1FileUrl) {
    docs.push({
      id: "tk1",
      label: "แบบ ทค.1",
      url: def.tk1FileUrl,
      filename: def.tk1FileName || "ทค.1.pdf",
    });
  }
  if (def?.presentationUrl) {
    docs.push({
      id: "slides",
      label: "สไลด์นำเสนอ",
      url: def.presentationUrl,
      filename: "presentation",
    });
  }
  if (def?.conditionFile) {
    docs.push({
      id: "revision",
      label: "ฉบับแก้ไขตามเงื่อนไข",
      url: def.conditionFile,
      filename: "revision",
    });
  }

  const defaultDocId =
    isConditional && docs.some((d) => d.id === "revision")
      ? "revision"
      : docs[0]?.id || "";
  const [activeDocId, setActiveDocId] = useState<string>(defaultDocId);
  const [mobileDocOpen, setMobileDocOpen] = useState<boolean>(false);
  const [pdfNumPages, setPdfNumPages] = useState<number>(0);
  const [pdfPage, setPdfPage] = useState<number>(1);
  const [pdfZoom, setPdfZoom] = useState<number>(100);

  const activeDoc = docs.find((d) => d.id === activeDocId) || docs[0] || null;

  const isPdfDoc = (doc: DocItem | null): boolean => {
    if (!doc) return false;
    const cleanUrl = doc.url.toLowerCase().split("?")[0];
    const cleanName = (doc.filename || "").toLowerCase();
    return cleanUrl.endsWith(".pdf") || cleanName.endsWith(".pdf");
  };

  const handleSelectDoc = (docId: string) => {
    setActiveDocId(docId);
    setPdfPage(1);
    setPdfZoom(100);
    setPdfNumPages(0);
  };

  // Map reviews by role
  const reviewsList: any[] = Array.isArray(def?.reviews) ? def.reviews : [];
  const getReviewByRole = (role: CommitteeRole) =>
    reviewsList.find((r) => r.role === role) || null;

  const advisorReview = getReviewByRole("ADVISOR");
  const expertReview = getReviewByRole("EXPERT");
  const instructorReview = getReviewByRole("INSTRUCTOR");

  // Resolve active evaluation role for current user (for single-role teachers or Admin switching)
  const initialEvalRole: CommitteeRole = myRoleSlot || "INSTRUCTOR";
  const getExistingForRole = (role: CommitteeRole) => {
    const rev = getReviewByRole(role);
    const legacyComment =
      role === "ADVISOR"
        ? def?.advisorExamComment
        : role === "EXPERT"
          ? def?.expertExamComment
          : def?.instructorExamComment;
    return {
      comment: rev?.comment ?? legacyComment ?? "",
      hasCondition: Boolean(rev?.hasCondition),
      conditionDetail: rev?.conditionDetail ?? "",
    };
  };

  const initialReview = getReviewByRole(initialEvalRole);
  const initialMine = getExistingForRole(initialEvalRole);
  const hasInitialSubmission = Boolean(
    initialMine.comment.trim() || initialMine.hasCondition
  );

  const [evalComment, setEvalComment] = useState<string>(initialMine.comment);
  const [evalHasCondition, setEvalHasCondition] = useState<boolean>(
    initialMine.hasCondition
  );
  const [evalConditionDetail, setEvalConditionDetail] = useState<string>(
    initialMine.conditionDetail
  );
  const [savedEval, setSavedEval] = useState<{
    comment: string;
    hasCondition: boolean;
    conditionDetail: string;
    updatedAt: string | Date | null;
    submitted: boolean;
  }>({
    comment: initialMine.comment.trim(),
    hasCondition: initialMine.hasCondition,
    conditionDetail: initialMine.conditionDetail.trim(),
    updatedAt: initialReview?.updatedAt ?? null,
    submitted: hasInitialSubmission,
  });
  const [isEditingEval, setIsEditingEval] = useState<boolean>(!hasInitialSubmission);

  // Active tab state
  const defaultTab: RoomTab = canEvaluate ? "MY_EVAL" : "ALL_REVIEWS";
  const [activeTab, setActiveTab] = useState<RoomTab>(defaultTab);

  // Grading tab states (Instructor / Admin)
  const [gradingStatus, setGradingStatus] = useState<
    "PASSED" | "CONDITIONAL_PASSED" | "REVISION_REQUIRED"
  >(isConditional ? "CONDITIONAL_PASSED" : "PASSED");
  const [gradingExamNote, setGradingExamNote] = useState<string>(def?.examNote || "");

  // Pre-populate conditional flags & per-teacher conditions from existing reviews or legacy flags
  const initAdvisorFlagged = Boolean(
    advisorReview?.hasCondition || (isConditional && def?.requireAdvisorClearance)
  );
  const initExpertFlagged = Boolean(
    def?.expertId &&
    (expertReview?.hasCondition || (isConditional && def?.requireExpertClearance))
  );
  const initInstructorFlagged = Boolean(
    instructorReview?.hasCondition || (isConditional && def?.requireInstructorClearance)
  );
  const anyFlaggedInitially =
    initAdvisorFlagged || initExpertFlagged || initInstructorFlagged;

  const [reqAdvisor, setReqAdvisor] = useState<boolean>(
    anyFlaggedInitially ? initAdvisorFlagged : true
  );
  const [reqExpert, setReqExpert] = useState<boolean>(initExpertFlagged);
  const [reqInstructor, setReqInstructor] = useState<boolean>(initInstructorFlagged);

  const [advCondDetail, setAdvCondDetail] = useState<string>(
    advisorReview?.conditionDetail ||
    (initAdvisorFlagged ? def?.conditionNote || "" : "")
  );
  const [expCondDetail, setExpCondDetail] = useState<string>(
    expertReview?.conditionDetail ||
    (initExpertFlagged ? def?.conditionNote || "" : "")
  );
  const [instCondDetail, setInstCondDetail] = useState<string>(
    instructorReview?.conditionDetail ||
    (initInstructorFlagged ? def?.conditionNote || "" : "")
  );

  // Sync grading defaults automatically whenever user enters GRADE tab
  const syncGradingFromCurrentReviews = () => {
    const aRev = getReviewByRole("ADVISOR");
    const eRev = getReviewByRole("EXPERT");
    const iRev = getReviewByRole("INSTRUCTOR");

    const aFlag = Boolean(
      aRev?.hasCondition || (isConditional && def?.requireAdvisorClearance)
    );
    const eFlag = Boolean(
      def?.expertId &&
      (eRev?.hasCondition || (isConditional && def?.requireExpertClearance))
    );
    const iFlag = Boolean(
      iRev?.hasCondition || (isConditional && def?.requireInstructorClearance)
    );
    const anyFlag = aFlag || eFlag || iFlag;

    setReqAdvisor(anyFlag ? aFlag : true);
    setReqExpert(eFlag);
    setReqInstructor(iFlag);

    if (aRev?.conditionDetail) setAdvCondDetail(aRev.conditionDetail);
    if (eRev?.conditionDetail) setExpCondDetail(eRev.conditionDetail);
    if (iRev?.conditionDetail) setInstCondDetail(iRev.conditionDetail);
  };

  // Clearance check for current user
  const { reqAdvisor: clrAdv, reqExpert: clrExp, reqInstructor: clrInst } =
    resolveRequiredClearances(def);
  const needsMyClearance =
    isConditional &&
    ((canReviewRoles.advisor && group.advisorId === user.id && clrAdv && !def?.advisorClearedAt) ||
      (canReviewRoles.expert && def?.expertId === user.id && clrExp && !def?.expertClearedAt) ||
      (canReviewRoles.instructor && clrInst && !def?.instructorClearedAt));

  const roleLabels: Record<CommitteeRole, string> = {
    ADVISOR: "อาจารย์ที่ปรึกษา",
    EXPERT: "กรรมการผู้เชี่ยวชาญ",
    INSTRUCTOR: "อาจารย์ประจำวิชา",
  };

  const normalizedComment = evalComment.trim();
  const normalizedConditionDetail = evalHasCondition ? evalConditionDetail.trim() : "";
  const hasEvalContent = Boolean(normalizedComment || evalHasCondition);
  const isConditionInvalid = evalHasCondition && !normalizedConditionDetail;
  const isEvalDirty =
    !savedEval.submitted ||
    normalizedComment !== savedEval.comment ||
    evalHasCondition !== savedEval.hasCondition ||
    normalizedConditionDetail !== savedEval.conditionDetail;
  const canSubmitEval = !isPending && hasEvalContent && !isConditionInvalid && isEvalDirty;

  const handleSaveMyEvaluation = () => {
    if (!myRoleSlot) return;
    if (!hasEvalContent) {
      setErrorMsg("กรุณาระบุความเห็นหรือเงื่อนไขที่ต้องแก้ไขอย่างน้อย 1 รายการก่อนส่ง");
      return;
    }
    if (isConditionInvalid) {
      setErrorMsg("กรุณาระบุรายละเอียดเงื่อนไขที่ต้องแก้ไขในส่วนของท่าน");
      return;
    }
    if (!isEvalDirty) return;

    const wasSubmitted = savedEval.submitted;
    setErrorMsg(null);
    setSuccessMsg(null);
    const fd = new FormData();
    fd.set("groupId", group.id);
    fd.set("roleSlot", myRoleSlot);
    fd.set("comment", normalizedComment);
    fd.set("hasCondition", evalHasCondition ? "true" : "false");
    fd.set("conditionDetail", normalizedConditionDetail);

    startTransition(async () => {
      const res = await saveCommitteeDefenseCommentAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSavedEval({
          comment: normalizedComment,
          hasCondition: evalHasCondition,
          conditionDetail: normalizedConditionDetail,
          updatedAt: res?.updatedAt ?? new Date().toISOString(),
          submitted: true,
        });
        setEvalComment(normalizedComment);
        setEvalConditionDetail(normalizedConditionDetail);
        setIsEditingEval(false);
        setSuccessMsg(
          wasSubmitted
            ? "บันทึกการแก้ไขความเห็นเรียบร้อยแล้ว"
            : "ส่งความเห็นกรรมการเรียบร้อยแล้ว"
        );
        router.refresh();
      }
    });
  };

  const handleCancelEditEval = () => {
    setEvalComment(savedEval.comment);
    setEvalHasCondition(savedEval.hasCondition);
    setEvalConditionDetail(savedEval.conditionDetail);
    setIsEditingEval(false);
    setErrorMsg(null);
  };

  const handleSubmitGrade = () => {
    if (gradingStatus === "CONDITIONAL_PASSED") {
      if (!reqAdvisor && !reqExpert && !reqInstructor) {
        setErrorMsg("กรุณาเลือกอาจารย์อย่างน้อย 1 ท่านที่ต้องตรวจรับรองงานแก้ไข");
        return;
      }
      if (reqAdvisor && !advCondDetail.trim()) {
        setErrorMsg("กรุณาระบุรายละเอียดเงื่อนไขสำหรับอาจารย์ที่ปรึกษา");
        return;
      }
      if (reqExpert && !expCondDetail.trim()) {
        setErrorMsg("กรุณาระบุรายละเอียดเงื่อนไขสำหรับกรรมการผู้เชี่ยวชาญ");
        return;
      }
      if (reqInstructor && !instCondDetail.trim()) {
        setErrorMsg("กรุณาระบุรายละเอียดเงื่อนไขสำหรับอาจารย์ประจำวิชา");
        return;
      }
    }

    const decisionTitle =
      gradingStatus === "PASSED"
        ? "ยืนยันผลสอบ: ผ่านสมบูรณ์"
        : gradingStatus === "CONDITIONAL_PASSED"
          ? "ยืนยันผลสอบ: ผ่านแบบมีเงื่อนไข"
          : "ยืนยันผลสอบ: ไม่ผ่าน / สอบแก้ตัว";

    setConfirmDialog({
      title: decisionTitle,
      description:
        gradingStatus === "PASSED"
          ? `ต้องการบันทึกผลสอบให้กลุ่ม "${group.titleTh}" เป็น ผ่านสมบูรณ์ เพื่อปลดล็อกบทที่ 1 และ ทค.2 ใช่หรือไม่?`
          : gradingStatus === "CONDITIONAL_PASSED"
            ? `ต้องการบันทึกผลสอบให้กลุ่ม "${group.titleTh}" เป็น ผ่านแบบมีเงื่อนไข ตามรายละเอียดแยกแต่ละท่านที่ระบุไว้ใช่หรือไม่?`
            : `ต้องการบันทึกผลสอบให้กลุ่ม "${group.titleTh}" เป็น สอบแก้ตัว เพื่อเปิดให้นัดสอบรอบใหม่ใช่หรือไม่?`,
      confirmLabel: "ยืนยันบันทึกผลการสอบ",
      variant: gradingStatus === "REVISION_REQUIRED" ? "danger" : "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);

        const fd = new FormData();
        fd.set("groupId", group.id);
        fd.set("status", gradingStatus);
        fd.set("examNote", gradingExamNote.trim());
        fd.set("requireAdvisor", reqAdvisor ? "true" : "false");
        fd.set("requireExpert", reqExpert ? "true" : "false");
        fd.set("requireInstructor", reqInstructor ? "true" : "false");
        fd.set("advisorConditionDetail", advCondDetail.trim());
        fd.set("expertConditionDetail", expCondDetail.trim());
        fd.set("instructorConditionDetail", instCondDetail.trim());

        startTransition(async () => {
          const res = await instructorRecordTopicDefenseAction(fd);
          if (res?.error) {
            setErrorMsg(res.error);
          } else {
            setSuccessMsg("บันทึกผลการสอบนำเสนอหัวข้อเรียบร้อยแล้ว");
            setActiveTab("ALL_REVIEWS");
            router.refresh();
          }
        });
      },
    });
  };

  const handleClearMyCondition = () => {
    const hasStudentWork = Boolean(def?.conditionFile || def?.conditionLink);
    setConfirmDialog({
      title: "ยืนยันตรวจรับรองงานแก้ไขตามเงื่อนไข",
      description: (
        <div className="space-y-2">
          <p>
            ยืนยันว่ากลุ่ม &ldquo;{group.titleTh}&rdquo; ได้แก้ไขเอกสารตรงตามเงื่อนไขในส่วนของคุณครบถ้วนแล้วใช่หรือไม่?
          </p>
          {!hasStudentWork && (
            <p className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
              หมายเหตุ: นักศึกษายังไม่ได้แนบไฟล์หรือลิงก์ฉบับแก้ไขเข้ามาในระบบ
            </p>
          )}
        </div>
      ),
      confirmLabel: "ยืนยันผ่านเงื่อนไข",
      variant: "primary",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        const fd = new FormData();
        fd.set("groupId", group.id);
        startTransition(async () => {
          const res = await committeeClearDefenseConditionAction(fd);
          if (res?.error) {
            setErrorMsg(res.error);
          } else {
            setSuccessMsg("บันทึกการตรวจรับรองเงื่อนไขในส่วนของคุณเรียบร้อยแล้ว");
            router.refresh();
          }
        });
      },
    });
  };

  const handleRevertExam = () => {
    setConfirmDialog({
      title: "ยืนยันย้อนกลับไปสถานะรอเริ่มสอบ",
      description: `ต้องการย้อนสถานะกลุ่ม "${group.titleTh}" กลับไปรอเริ่มสอบ (หรือปรับเวลานัดใหม่) ใช่หรือไม่?`,
      confirmLabel: "ยืนยันย้อนกลับ",
      variant: "warning",
      onConfirm: () => {
        setConfirmDialog(null);
        setErrorMsg(null);
        setSuccessMsg(null);
        startTransition(async () => {
          const fd = new FormData();
          fd.append("groupId", group.id);
          const res = await instructorRevertStartDefenseAction(fd);
          if (res?.error) setErrorMsg(res.error);
          else {
            router.push("/defense");
          }
        });
      },
    });
  };

  const committeeItems: Array<{
    role: CommitteeRole;
    roleLabel: string;
    name: string;
    review: any;
    legacyComment?: string | null;
    requiresClearance: boolean;
    clearedAt?: string | Date | null;
  }> = [
      {
        role: "ADVISOR",
        roleLabel: "อาจารย์ที่ปรึกษา",
        name: group.advisor?.name || "-",
        review: advisorReview,
        legacyComment: def?.advisorExamComment,
        requiresClearance: isConditional && clrAdv,
        clearedAt: def?.advisorClearedAt,
      },
      {
        role: "EXPERT",
        roleLabel: "กรรมการผู้เชี่ยวชาญ",
        name: def?.expert?.name || "ยังไม่ระบุ",
        review: expertReview,
        legacyComment: def?.expertExamComment,
        requiresClearance: isConditional && clrExp,
        clearedAt: def?.expertClearedAt,
      },
      {
        role: "INSTRUCTOR",
        roleLabel: "อาจารย์ประจำวิชา",
        name: group.track?.instructor?.name || "-",
        review: instructorReview,
        legacyComment: def?.instructorExamComment,
        requiresClearance: isConditional && clrInst,
        clearedAt: def?.instructorClearedAt,
      },
    ];

  const reviewedCount = committeeItems.filter((item) =>
    Boolean((item.review?.comment ?? item.legacyComment ?? "").trim() || item.review?.hasCondition)
  ).length;

  const renderDocumentBody = (
    doc: DocItem | null,
    options?: { showBuiltInControls?: boolean }
  ) => {
    if (!doc) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-ink-muted">
          <FileText className="w-10 h-10 text-ink-muted/50 mb-2" />
          <p className="font-semibold text-ink-secondary">ยังไม่มีไฟล์เอกสารแนบในระบบ</p>
        </div>
      );
    }

    if (isPdfDoc(doc)) {
      return (
        <PdfDocumentViewer
          key={doc.url}
          url={doc.url}
          title={doc.label}
          page={pdfPage}
          onPageChange={setPdfPage}
          zoomPercent={pdfZoom}
          onZoomChange={setPdfZoom}
          onDocumentLoaded={({ numPages }) => setPdfNumPages(numPages)}
          showBuiltInControls={options?.showBuiltInControls ?? false}
        />
      );
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-canvas/40">
        <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <FileText className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-ink">{doc.label}</p>
          <p className="text-xs text-ink-muted">
            ไฟล์ประเภทนี้ไม่สามารถแสดงตัวอย่างในเบราว์เซอร์ได้โดยตรง
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <a
            href={doc.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-hairline text-xs font-semibold text-primary hover:bg-emerald-50 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>เปิดในแท็บใหม่</span>
          </a>
          <a
            href={`${doc.url}?download=1`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-xs font-semibold text-white transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ดาวน์โหลดไฟล์</span>
          </a>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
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

      {/* Top Sticky Context Header */}
      <div className="bg-surface border border-hairline rounded-3xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/defense"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-canvas hover:bg-surface-tonal border border-hairline text-xs font-semibold text-ink-secondary transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าคิวสอบ</span>
              </Link>

              <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-canvas text-ink-secondary">
                {group.projectCode || "PROJECT"}
              </span>

              {group.track && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-canvas text-ink-secondary">
                  {getProgramLevelLabel(group.track.level)} • {group.track.majorName}
                </span>
              )}

              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${isPassed
                    ? "text-emerald-700"
                    : isConditional
                      ? "text-amber-700"
                      : isExamActive
                        ? "text-blue-700"
                        : isRevision
                          ? "text-rose-700"
                          : "text-ink-muted"
                  }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${isPassed
                      ? "bg-emerald-500"
                      : isConditional
                        ? "bg-amber-500"
                        : isExamActive
                          ? "bg-blue-500 animate-pulse"
                          : isRevision
                            ? "bg-rose-500"
                            : "bg-slate-400"
                    }`}
                />
                <span>
                  {isPassed
                    ? "ผ่านสมบูรณ์"
                    : isConditional
                      ? "ผ่านแบบมีเงื่อนไข"
                      : isExamActive
                        ? "กำลังสอบนำเสนอหัวข้อ"
                        : isRevision
                          ? "สอบแก้ตัว"
                          : "รอเข้าห้องสอบ"}
                </span>
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-bold text-ink leading-snug">
              {group.titleTh}
            </h2>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              <span>
                ที่ปรึกษา: <strong className="text-ink-secondary">{group.advisor?.name || "-"}</strong>
              </span>
              {def?.expert?.name && (
                <span>
                  ผู้เชี่ยวชาญ: <strong className="text-ink-secondary">{def.expert.name}</strong>
                </span>
              )}
              {def?.scheduledDate && (
                <span>
                  นัดสอบ:{" "}
                  <strong className="text-ink-secondary">
                    {new Date(def.scheduledDate).toLocaleString("th-TH", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}{" "}
                    น.
                  </strong>
                </span>
              )}
              {def?.room && (
                <span>
                  ห้อง/สถานที่: <strong className="text-ink-secondary">{def.room}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Mobile Full-Screen Document Preview Trigger */}
            {docs.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileDocOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-primary hover:bg-emerald-100 transition"
              >
                <Eye className="w-4 h-4" />
                <span>ดูเอกสาร ({activeDoc?.label || "ทค.1"})</span>
              </button>
            )}

            {canGrade && isExamActive && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleRevertExam}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-hairline hover:bg-canvas text-xs font-semibold text-ink-secondary transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ย้อนกลับไปรอสอบ</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile quick external links */}
        {(def?.presentationLink || def?.conditionLink) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-hairline/70 lg:hidden text-xs">
            {def?.presentationLink && /^https?:\/\//i.test(def.presentationLink) && (
              <a
                href={def.presentationLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-canvas border border-hairline text-primary font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิดลิงก์นำเสนอ</span>
              </a>
            )}
            {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
              <a
                href={def.conditionLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิดลิงก์งานแก้ไข</span>
              </a>
            )}
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-status-danger-bg text-status-danger-fg text-xs font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-status-success-bg text-status-success-fg text-xs font-medium flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main 2-Pane Split on Desktop (1-Pane Workspace on Mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT PANE (Desktop Only): Clean M3 Canvas PDF / Document Viewer */}
        <div className="hidden lg:flex lg:col-span-7 flex-col bg-surface border border-hairline rounded-3xl overflow-hidden lg:h-[calc(100vh-220px)] min-h-[540px] shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="px-4 py-3 border-b border-hairline bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {docs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => handleSelectDoc(doc.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${activeDoc?.id === doc.id
                      ? "bg-primary text-white border border-emerald-600 shadow-2xs"
                      : "bg-canvas text-ink-secondary border border-hairline hover:bg-surface-tonal"
                    }`}
                >
                  {doc.label}
                </button>
              ))}

              {def?.presentationLink && /^https?:\/\//i.test(def.presentationLink) && (
                <a
                  href={def.presentationLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-canvas hover:bg-surface-tonal border border-hairline text-xs font-semibold text-primary transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>ลิงก์นำเสนอ</span>
                </a>
              )}
              {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
                <a
                  href={def.conditionLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-800 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/30"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>ลิงก์งานแก้ไข</span>
                </a>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isPdfDoc(activeDoc) && pdfNumPages > 0 && (
                <div className="inline-flex items-center gap-0.5 rounded-xl bg-canvas border border-hairline px-1 py-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={pdfPage <= 1}
                    onClick={() => setPdfPage((prev) => Math.max(1, prev - 1))}
                    title="หน้าก่อนหน้า"
                    aria-label="หน้าก่อนหน้า"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 tabular-nums text-[11px] font-semibold text-ink">
                    {pdfPage} / {pdfNumPages}
                  </span>
                  <button
                    type="button"
                    disabled={pdfPage >= pdfNumPages}
                    onClick={() => setPdfPage((prev) => Math.min(pdfNumPages, prev + 1))}
                    title="หน้าถัดไป"
                    aria-label="หน้าถัดไป"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <span aria-hidden="true" className="w-px h-4 bg-hairline mx-1" />

                  <button
                    type="button"
                    disabled={pdfZoom <= 60}
                    onClick={() => setPdfZoom((prev) => Math.max(60, prev - 20))}
                    title="ย่อขนาดเอกสาร"
                    aria-label="ย่อขนาดเอกสาร"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfZoom(100)}
                    title="รีเซ็ตขนาดพอดีกรอบ"
                    className="min-w-[40px] h-7 px-1 rounded-lg text-[11px] font-semibold tabular-nums text-ink hover:bg-surface transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    {pdfZoom}%
                  </button>
                  <button
                    type="button"
                    disabled={pdfZoom >= 200}
                    onClick={() => setPdfZoom((prev) => Math.min(200, prev + 20))}
                    title="ขยายขนาดเอกสาร"
                    aria-label="ขยายขนาดเอกสาร"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface disabled:opacity-35 disabled:pointer-events-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {activeDoc && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={activeDoc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface border border-hairline hover:bg-canvas text-xs font-semibold text-ink-secondary transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                    title="เปิดในแท็บใหม่"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>แท็บใหม่</span>
                  </a>
                  <a
                    href={`${activeDoc.url}?download=1`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface border border-hairline hover:bg-canvas text-xs font-semibold text-ink-secondary transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                    title="ดาวน์โหลดไฟล์"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>โหลด</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          {renderDocumentBody(activeDoc, { showBuiltInControls: false })}
        </div>

        {/* RIGHT PANE: Evaluation Tabs */}
        <div className="lg:col-span-5 flex flex-col bg-surface border border-hairline rounded-3xl overflow-hidden lg:h-[calc(100vh-220px)] min-h-[540px] shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {/* Tab Header */}
          <div className="px-4 pt-3 pb-2 border-b border-hairline flex items-center gap-1.5 bg-surface shrink-0 overflow-x-auto no-scrollbar">
            {canEvaluate && (
              <button
                type="button"
                onClick={() => setActiveTab("MY_EVAL")}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${activeTab === "MY_EVAL"
                    ? "bg-primary text-white shadow-2xs"
                    : "text-ink-secondary hover:bg-canvas"
                  }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>ประเมิน (ของฉัน)</span>
                {savedEval.submitted && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${
                      activeTab === "MY_EVAL" ? "text-emerald-100" : "text-emerald-600"
                    }`}
                  />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab("ALL_REVIEWS")}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${activeTab === "ALL_REVIEWS"
                  ? "bg-primary text-white shadow-2xs"
                  : "text-ink-secondary hover:bg-canvas"
                }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>สรุปกรรมการ ({reviewedCount}/3)</span>
            </button>

            {canGrade && (isExamActive || isConditional) && (
              <button
                type="button"
                onClick={() => {
                  syncGradingFromCurrentReviews();
                  setActiveTab("GRADE");
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${activeTab === "GRADE"
                    ? "bg-primary text-white shadow-2xs"
                    : "text-ink-secondary hover:bg-canvas"
                  }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>ตัดสินผลสอบ</span>
              </button>
            )}
          </div>

          {/* Tab Body */}
          {activeTab === "MY_EVAL" && canEvaluate && myRoleSlot && (
            savedEval.submitted && !isEditingEval ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-hairline/80">
                    <div>
                      <span className="text-[11px] font-semibold text-primary block">
                        บทบาทของคุณในการสอบครั้งนี้
                      </span>
                      <p className="text-sm font-bold text-ink mt-0.5">
                        {user.name} ({roleLabels[myRoleSlot]})
                      </p>
                    </div>
                    <div className="text-right space-y-1">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ส่งความเห็นแล้ว</span>
                      </span>
                      {savedEval.updatedAt && (
                        <p className="text-[11px] text-ink-muted">
                          อัปเดตเมื่อ{" "}
                          {new Date(savedEval.updatedAt).toLocaleString("th-TH", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}{" "}
                          น.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-canvas/60 border border-hairline space-y-1.5">
                    <span className="font-semibold text-ink-secondary block">
                      ความเห็นและข้อเสนอแนะทั่วไป
                    </span>
                    <ExpandableLongText
                      text={savedEval.comment}
                      emptyLabel="ไม่ได้ระบุความเห็นทั่วไป"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-semibold text-ink-secondary block">
                      เงื่อนไขแก้ไขก่อนผ่าน (เฉพาะในส่วนของคุณ)
                    </span>
                    {savedEval.hasCondition ? (
                      <div className="border-l-4 border-amber-400 bg-amber-50/70 rounded-r-xl p-3 space-y-1">
                        <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>มีเงื่อนไขต้องแก้ไข</span>
                        </span>
                        <ExpandableLongText text={savedEval.conditionDetail} />
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>ไม่มีเงื่อนไขแก้ไขเพิ่มเติม</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-hairline bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] text-ink-muted">
                    แก้ไขได้จนกว่าอาจารย์ประจำวิชาจะตัดสินผลสอบ
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingEval(true);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-surface border border-hairline hover:bg-canvas text-ink-secondary font-semibold text-xs transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>แก้ไขความเห็น</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline/80">
                    <div>
                      <span className="text-[11px] font-semibold text-primary block">
                        บทบาทของคุณในการสอบครั้งนี้
                      </span>
                      <p className="text-sm font-bold text-ink mt-0.5">
                        {user.name} ({roleLabels[myRoleSlot]})
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold text-ink-secondary">
                        ความเห็นและข้อเสนอแนะทั่วไป
                      </label>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {evalComment.length}/{MAX_COMMENT_LENGTH}
                      </span>
                    </div>
                    <textarea
                      maxLength={MAX_COMMENT_LENGTH}
                      value={evalComment}
                      onChange={(e) => setEvalComment(e.target.value)}
                      rows={6}
                      placeholder="พิมพ์ความเห็น ข้อเสนอแนะทางวิชาการ หรือจุดที่ควรเพิ่มเติมสำหรับโครงงานนี้ (ข้อความยาวจะจัดเก็บและย่อ-ขยายให้อัตโนมัติ)..."
                      className="w-full min-h-[150px] p-3.5 rounded-2xl border border-hairline bg-canvas/50 focus:bg-surface text-xs leading-relaxed text-ink focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-y"
                    />
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <label className="block font-semibold text-ink-secondary">
                      เงื่อนไขแก้ไขก่อนผ่าน (เฉพาะในส่วนของคุณ)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEvalHasCondition(false)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-1.5 ${!evalHasCondition
                            ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                            : "bg-surface border-hairline text-ink-secondary hover:bg-canvas"
                          }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ไม่มีเงื่อนไขเพิ่มเติม</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEvalHasCondition(true)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition flex items-center justify-center gap-1.5 ${evalHasCondition
                            ? "bg-amber-50 border-amber-400 text-amber-950"
                            : "bg-surface border-hairline text-ink-secondary hover:bg-canvas"
                          }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>มีเงื่อนไขต้องแก้ไข</span>
                      </button>
                    </div>

                    {evalHasCondition && (
                      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-semibold text-amber-950">
                            รายละเอียดเงื่อนไขที่ต้องแก้ไขในส่วนของคุณ <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[11px] text-amber-800/80 tabular-nums">
                            {evalConditionDetail.length}/{MAX_COMMENT_LENGTH}
                          </span>
                        </div>
                        <textarea
                          maxLength={MAX_COMMENT_LENGTH}
                          value={evalConditionDetail}
                          onChange={(e) => setEvalConditionDetail(e.target.value)}
                          rows={4}
                          placeholder="เช่น ปรับ ER Diagram ให้ตรงกับขอบเขตบทที่ 1 และระบุเครื่องมือพัฒนาใน ทค.1..."
                          className="w-full p-3 rounded-xl border border-amber-300 bg-white text-xs leading-relaxed text-ink focus:outline-none focus:ring-2 focus:ring-amber-300 resize-y"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-hairline bg-surface flex items-center justify-end gap-2 shrink-0">
                  {savedEval.submitted && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleCancelEditEval}
                      className="px-4 py-2.5 rounded-xl bg-surface border border-hairline hover:bg-canvas disabled:opacity-50 text-ink-secondary font-semibold text-xs transition"
                    >
                      ยกเลิก
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canSubmitEval}
                    onClick={handleSaveMyEvaluation}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs shadow-xs transition inline-flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isPending
                        ? "กำลังบันทึก..."
                        : savedEval.submitted
                          ? "บันทึกการแก้ไข"
                          : "ส่งความเห็นกรรมการ"}
                    </span>
                  </button>
                </div>
              </div>
            )
          )}

          {activeTab === "ALL_REVIEWS" && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
                {/* Submitted Conditional Revision Work Banner */}
                {isConditional && (def?.conditionFile || def?.conditionLink) && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                    <span className="font-bold text-emerald-950 block">
                      เอกสาร / ลิงก์ฉบับแก้ไขที่นักศึกษาส่งมาแล้ว:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {def?.conditionFile && (
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectDoc("revision");
                            if (typeof window !== "undefined" && window.innerWidth < 1024) {
                              setMobileDocOpen(true);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-primary font-semibold hover:bg-emerald-50 transition"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>ดูไฟล์ฉบับแก้ไข</span>
                        </button>
                      )}
                      {def?.conditionLink && /^https?:\/\//i.test(def.conditionLink) && (
                        <a
                          href={def.conditionLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-hairline text-blue-700 font-semibold hover:bg-canvas transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>เปิดลิงก์งานแก้ไข</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Conditional Progress Summary for Instructor / Admin */}
                {isConditional &&
                  canGrade &&
                  (() => {
                    const reqItems = committeeItems.filter((item) => item.requiresClearance);
                    if (reqItems.length === 0) return null;
                    const clearedCount = reqItems.filter((item) => Boolean(item.clearedAt)).length;
                    return (
                      <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-950">
                            ความคืบหน้าการตรวจรับรองเงื่อนไข ({clearedCount}/{reqItems.length} ท่าน)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {reqItems.map((item) => (
                            <span
                              key={item.role}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                item.clearedAt
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {item.clearedAt ? "✓" : "⏳"} {item.roleLabel}
                              {item.clearedAt ? " (ผ่านแล้ว)" : " (รอตรวจ)"}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                {/* Scoped Condition Card for Advisor / Expert (sees only own condition) */}
                {isConditional &&
                  !canGrade &&
                  myRoleSlot &&
                  (() => {
                    const myItem = committeeItems.find((item) => item.role === myRoleSlot);
                    if (!myItem?.requiresClearance) return null;
                    const myCondText =
                      myItem.review?.conditionDetail?.trim() ||
                      def?.conditionNote ||
                      "ปรับปรุงตามข้อเสนอแนะของคณะกรรมการ";
                    return (
                      <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-950 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>เงื่อนไขที่ต้องตรวจรับรอง (ในส่วนของคุณ)</span>
                          </span>
                          {myItem.clearedAt ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>รับรองผ่านแล้ว</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 shrink-0">
                              <Clock className="w-3 h-3" />
                              <span>รอตรวจเงื่อนไข</span>
                            </span>
                          )}
                        </div>
                        <ExpandableLongText text={myCondText} />
                      </div>
                    );
                  })()}

                {def?.examNote && (isPassed || isRevision || isConditional) && (
                  <div className="p-3.5 rounded-2xl bg-canvas border border-hairline space-y-1">
                    <span className="font-semibold text-ink-secondary block">
                      สรุปบันทึกผลจากอาจารย์ประจำวิชา:
                    </span>
                    <ExpandableLongText text={def.examNote} />
                  </div>
                )}

                {/* Vertical 1-Column Committee Review Stream */}
                <div className="divide-y divide-hairline">
                  {committeeItems.map((item) => {
                    const commentText = item.review?.comment ?? item.legacyComment ?? "";
                    const hideInlineCondition =
                      isConditional && !canGrade && myRoleSlot !== null;
                    const condText =
                      !hideInlineCondition && item.review?.hasCondition
                        ? item.review?.conditionDetail
                        : null;
                    const showClearanceBadge =
                      item.requiresClearance && !hideInlineCondition;

                    return (
                      <div key={item.role} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">
                              {item.name?.charAt(0) || "อ"}
                            </div>
                            <div className="min-w-0">
                              <span className="text-[11px] font-semibold text-ink-muted block">
                                {item.roleLabel}
                                {canGrade && item.role === "INSTRUCTOR" && item.requiresClearance && (
                                  <span className="ml-1.5 text-amber-700">(ในส่วนของคุณ)</span>
                                )}
                              </span>
                              <p className="text-sm font-bold text-ink truncate">{item.name}</p>
                            </div>
                          </div>

                          {showClearanceBadge ? (
                            item.clearedAt ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>รับรองผ่านแล้ว</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 shrink-0">
                                <Clock className="w-3 h-3" />
                                <span>รอตรวจเงื่อนไข</span>
                              </span>
                            )
                          ) : !hideInlineCondition && item.review?.hasCondition ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                              <span>เสนอเงื่อนไขแก้ไข</span>
                            </span>
                          ) : commentText ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-canvas text-ink-secondary shrink-0">
                              <span>บันทึกความเห็นแล้ว</span>
                            </span>
                          ) : null}
                        </div>

                        <div className="pl-10 space-y-2.5">
                          <ExpandableLongText
                            text={commentText}
                            emptyLabel="ยังไม่มีการบันทึกความเห็น"
                          />

                          {condText && (
                            <div className="border-l-4 border-amber-400 bg-amber-50/70 rounded-r-xl p-3 space-y-1">
                              <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>เงื่อนไขที่ต้องแก้ไขก่อนผ่าน</span>
                              </span>
                              <ExpandableLongText text={condText} />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {needsMyClearance && (
                <div className="px-5 py-3.5 border-t border-hairline bg-amber-50/70 flex items-center justify-end shrink-0">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleClearMyCondition}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ตรวจและอนุญาตผ่านเงื่อนไข (ในส่วนของฉัน)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "GRADE" && canGrade && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-5 overflow-y-auto flex-1 space-y-5 text-xs">
                <div className="space-y-2">
                  <label className="block font-bold text-ink">
                    เลือกมติผลการตัดสินของคณะกรรมการ <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          value: "PASSED",
                          title: "ผ่านสมบูรณ์",
                          desc: "ปลดล็อกบทที่ 1 และ ทค.2 ทันที",
                          dotCls: "bg-emerald-500",
                          activeCls:
                            "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-100 text-emerald-950",
                        },
                        {
                          value: "CONDITIONAL_PASSED",
                          title: "ผ่านแบบมีเงื่อนไข",
                          desc: "กำหนดอาจารย์ที่ต้องตรวจงานแก้และเงื่อนไขแยกแต่ละท่าน",
                          dotCls: "bg-amber-500",
                          activeCls:
                            "border-amber-500 bg-amber-50/80 ring-2 ring-amber-100 text-amber-950",
                        },
                        {
                          value: "REVISION_REQUIRED",
                          title: "ไม่ผ่าน / สอบแก้ตัว",
                          desc: "เปิดให้นักศึกษาเชิญผู้เชี่ยวชาญและนัดสอบรอบใหม่",
                          dotCls: "bg-rose-500",
                          activeCls:
                            "border-rose-500 bg-rose-50/80 ring-2 ring-rose-100 text-rose-950",
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = gradingStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setGradingStatus(opt.value)}
                          className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${selected
                              ? opt.activeCls
                              : "border-hairline bg-surface hover:bg-canvas text-ink-secondary"
                            }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${opt.dotCls}`} />
                          <div>
                            <span className="font-bold text-xs block">{opt.title}</span>
                            <span className="text-[11px] opacity-80 block mt-0.5">{opt.desc}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Teacher Conditional Clearance Setup */}
                {gradingStatus === "CONDITIONAL_PASSED" && (
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3.5">
                    <div>
                      <span className="font-bold text-amber-950 block">
                        กำหนดผู้ตรวจรับรองงานแก้ไข และเงื่อนไขแยกตามอาจารย์แต่ละท่าน *
                      </span>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        ระบบดึงรายละเอียดจากความเห็นที่กรรมการพิมพ์ไว้ให้อัตโนมัติ (แก้ไขหรือกรอกเพิ่มเติมได้)
                      </p>
                    </div>

                    {/* 1. Advisor */}
                    <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={reqAdvisor}
                          onChange={(e) => setReqAdvisor(e.target.checked)}
                          className="rounded"
                        />
                        <span>อาจารย์ที่ปรึกษา ({group.advisor?.name || "-"})</span>
                      </label>
                      {reqAdvisor && (
                        <div className="space-y-1">
                          <textarea
                            rows={2}
                            maxLength={MAX_COMMENT_LENGTH}
                            value={advCondDetail}
                            onChange={(e) => setAdvCondDetail(e.target.value)}
                            placeholder="ระบุสิ่งที่ต้องแก้ไขในส่วนของอาจารย์ที่ปรึกษา..."
                            className="w-full p-2.5 rounded-xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-amber-300"
                          />
                          <div className="text-right text-[10px] text-ink-muted tabular-nums">
                            {advCondDetail.length}/{MAX_COMMENT_LENGTH}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 2. Expert */}
                    <div
                      className={`p-3 rounded-xl bg-white border border-amber-200 space-y-2 ${def?.expertId ? "" : "opacity-55"
                        }`}
                    >
                      <label
                        className={`flex items-center gap-2 font-semibold text-ink ${def?.expertId ? "cursor-pointer" : "cursor-not-allowed"
                          }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!def?.expertId}
                          checked={Boolean(def?.expertId) && reqExpert}
                          onChange={(e) => setReqExpert(e.target.checked)}
                          className="rounded"
                        />
                        <span>
                          กรรมการผู้เชี่ยวชาญ ({def?.expert?.name || "ยังไม่ระบุ"})
                        </span>
                      </label>
                      {Boolean(def?.expertId) && reqExpert && (
                        <div className="space-y-1">
                          <textarea
                            rows={2}
                            maxLength={MAX_COMMENT_LENGTH}
                            value={expCondDetail}
                            onChange={(e) => setExpCondDetail(e.target.value)}
                            placeholder="ระบุสิ่งที่ต้องแก้ไขในส่วนของกรรมการผู้เชี่ยวชาญ..."
                            className="w-full p-2.5 rounded-xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-amber-300"
                          />
                          <div className="text-right text-[10px] text-ink-muted tabular-nums">
                            {expCondDetail.length}/{MAX_COMMENT_LENGTH}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. Instructor */}
                    <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={reqInstructor}
                          onChange={(e) => setReqInstructor(e.target.checked)}
                          className="rounded"
                        />
                        <span>
                          อาจารย์ประจำวิชา ({group.track?.instructor?.name || "-"})
                        </span>
                      </label>
                      {reqInstructor && (
                        <div className="space-y-1">
                          <textarea
                            rows={2}
                            maxLength={MAX_COMMENT_LENGTH}
                            value={instCondDetail}
                            onChange={(e) => setInstCondDetail(e.target.value)}
                            placeholder="ระบุสิ่งที่ต้องแก้ไขในส่วนของอาจารย์ประจำวิชา..."
                            className="w-full p-2.5 rounded-xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-amber-300"
                          />
                          <div className="text-right text-[10px] text-ink-muted tabular-nums">
                            {instCondDetail.length}/{MAX_COMMENT_LENGTH}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-semibold text-ink-secondary">
                      ข้อเสนอแนะภาพรวมเพิ่มเติม (ไม่บังคับ)
                    </label>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {gradingExamNote.length}/{MAX_COMMENT_LENGTH}
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={MAX_COMMENT_LENGTH}
                    value={gradingExamNote}
                    onChange={(e) => setGradingExamNote(e.target.value)}
                    placeholder="สรุปผลหรือข้อแนะนำเพิ่มเติมถึงกลุ่มโครงงาน..."
                    className="w-full p-3 rounded-2xl border border-hairline bg-canvas/50 focus:bg-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-y"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-hairline bg-surface flex items-center justify-end shrink-0">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSubmitGrade}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition inline-flex items-center justify-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isPending ? "กำลังบันทึกผล..." : "ยืนยันบันทึกผลการสอบ"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MOBILE FULL-SCREEN DOCUMENT PREVIEW OVERLAY (preserves unsaved form state underneath!) */}
      {mobileDocOpen && (
        <div
          className="fixed inset-0 z-50 bg-surface flex flex-col lg:hidden animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="เปิดดูเอกสารประกอบการสอบ"
        >
          <div className="px-4 py-3 border-b border-hairline bg-surface flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileDocOpen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-canvas border border-hairline text-xs font-semibold text-ink transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>กลับไปหน้าประเมิน</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeDoc && (
                <>
                  <a
                    href={activeDoc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-xl bg-canvas border border-hairline text-ink-secondary"
                    aria-label="เปิดในแท็บใหม่"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <a
                    href={`${activeDoc.url}?download=1`}
                    className="p-2 rounded-xl bg-canvas border border-hairline text-ink-secondary"
                    aria-label="ดาวน์โหลดไฟล์"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => setMobileDocOpen(false)}
                className="p-2 rounded-xl text-ink-secondary hover:bg-canvas"
                aria-label="ปิดตัวอย่างเอกสาร"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {docs.length > 1 && (
            <div className="px-4 py-2 border-b border-hairline bg-canvas/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {docs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => handleSelectDoc(doc.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${activeDoc?.id === doc.id
                      ? "bg-primary text-white border border-emerald-600"
                      : "bg-surface border border-hairline text-ink-secondary"
                    }`}
                >
                  {doc.label}
                </button>
              ))}
            </div>
          )}

          {renderDocumentBody(activeDoc, { showBuiltInControls: true })}
        </div>
      )}
    </div>
  );
}
