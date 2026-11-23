"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  updateProjectGroupAction,
  studentSubmitTk1Action,
  instructorReviewTk1Action,
  studentInviteExpertAction,
  studentCancelOrReinviteExpertAction,
  expertRespondDefenseInvitationAction,
  studentRequestInstructorDefenseAction,
  instructorAdjustOrConfirmDefenseAction,
  instructorRecordTopicDefenseAction,
  studentSubmitDefenseConditionAction,
  advisorClearDefenseConditionAction,
} from "@/actions/groupAndDefenseActions";
import { getProgramLevelLabel } from "@/lib/permissions";
import {
  CalendarCheck,
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  Lock,
  ArrowRight,
  Sparkles,
  FileText,
  UserCheck,
  CheckCircle2,
  Send,
  Upload,
  Check,
  X,
  Edit3,
  Info,
  ShieldCheck,
  Users,
} from "lucide-react";

interface DefenseClientViewProps {
  user: any;
  group: any;
  eligibleGroups?: any[];
  teachers?: any[];
  expertInvitations?: any[];
  advisorConditionalGroups?: any[];
  isDeptHead?: boolean;
  isAdmin?: boolean;
}

type InstructorFilter =
  | "ALL"
  | "TK1_PENDING"
  | "DEFENSE_QUEUE"
  | "SCHEDULED"
  | "PASSED"
  | "REVISION";

function toLocalDateTimeInputValue(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function DefenseClientView({
  user,
  group,
  eligibleGroups = [],
  teachers = [],
  expertInvitations = [],
  advisorConditionalGroups = [],
  isDeptHead = false,
  isAdmin = false,
}: DefenseClientViewProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter for Instructor / Admin view
  const [activeFilter, setActiveFilter] = useState<InstructorFilter>("ALL");

  // TK1 Review state (Instructor)
  const [tk1Comments, setTk1Comments] = useState<Record<string, string>>({});
  const [expandedTk1GroupId, setExpandedTk1GroupId] = useState<string | null>(null);

  // Expert Rejection Inline state (Advisor Inbox)
  const [rejectingDefenseId, setRejectingDefenseId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("ติดภารกิจทางวิชาการ");

  // Instructor Scheduling Modal state
  const [schedulingGroupId, setSchedulingGroupId] = useState<string | null>(null);
  const [schedulingDate, setSchedulingDate] = useState<string>("");
  const [schedulingRoom, setSchedulingRoom] = useState<string>("");
  const [schedulingNote, setSchedulingNote] = useState<string>("");
  const [schedulingExpertId, setSchedulingExpertId] = useState<string>("");

  // Instructor Grading Modal state
  const [gradingGroupId, setGradingGroupId] = useState<string | null>(null);
  const [gradingStatus, setGradingStatus] = useState<
    "PASSED" | "CONDITIONAL_PASSED" | "REVISION_REQUIRED" | "MISSED"
  >("PASSED");
  const [gradingExamNote, setGradingExamNote] = useState<string>("");
  const [gradingConditionNote, setGradingConditionNote] = useState<string>("");

  // Student TK1 + Topic Defense Form states
  const defense = group?.topicDefense;
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [tk1NoteInput, setTk1NoteInput] = useState<string>(defense?.tk1Note || "");
  const [selectedExpertId, setSelectedExpertId] = useState<string>("");
  const [expertInviteDetails, setExpertInviteDetails] = useState<string>("");
  const [proposedDate, setProposedDate] = useState<string>("");
  const [proposedRoom, setProposedRoom] = useState<string>("");
  const [proposedDetails, setProposedDetails] = useState<string>("");
  const [showEditProposal, setShowEditProposal] = useState<boolean>(false);
  const [conditionNoteInput, setConditionNoteInput] = useState<string>("");

  // Student Status Flags
  const tk1Status: string = defense?.tk1Status || "NOT_SUBMITTED";
  const isTk1Approved = tk1Status === "APPROVED";
  const isTk1PendingInstructor = tk1Status === "PENDING_INSTRUCTOR";
  const isTk1PendingDeptHead = tk1Status === "PENDING_DEPT_HEAD";
  const isTk1ChangesRequested =
    tk1Status === "CHANGES_REQUESTED_INSTRUCTOR" ||
    tk1Status === "CHANGES_REQUESTED_DEPT_HEAD";

  const isDefensePassed = defense?.status === "PASSED";
  const isConditionalPassed = defense?.status === "CONDITIONAL_PASSED";
  const isRevisionRequired = defense?.status === "REVISION_REQUIRED";
  const isMissed = defense?.status === "MISSED";
  const isRevisionOrMissed = isRevisionRequired || isMissed;
  const isExpertAccepted = defense?.expertStatus === "ACCEPTED";
  const isExpertPending = defense?.expertStatus === "PENDING";
  const isInstructorRequested = defense?.status === "INSTRUCTOR_REQUESTED";
  const isScheduled = defense?.status === "SCHEDULED";

  const schedulingMode: string =
    group?.track?.defenseSchedulingMode || "STUDENT_BOOKING";
  const attemptNumber: number = defense?.attemptNumber || 1;
  const totalWeeks: number = group?.track?.totalWeeks || 18;

  // Determine whether round 1 instructor-first mode is still waiting for instructor to schedule
  const isWaitingInstructorFirst =
    isTk1Approved &&
    schedulingMode === "INSTRUCTOR_FIRST" &&
    !isScheduled &&
    !isRevisionOrMissed &&
    attemptNumber === 1 &&
    !isExpertAccepted &&
    !isExpertPending &&
    !isInstructorRequested;

  // Teachers eligible as experts (exclude group's own advisor)
  const availableExperts = teachers.filter((t) => t.id !== group?.advisorId);

  // ========================== HANDLERS ==========================

  const handleSubmitTk1 = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!group?.id) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData(e.currentTarget);
    fd.set("groupId", group.id);
    fd.set("tk1Note", tk1NoteInput);

    startTransition(async () => {
      const res = await studentSubmitTk1Action(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          "ยื่นคำร้องขออนุมัติแบบเสนอหัวข้อ (ทค.1) เรียบร้อยแล้ว! รออาจารย์ประจำวิชาตรวจสอบ (ด่าน 2/3)"
        );
      }
    });
  };

  const handleInstructorTk1Decision = (
    groupId: string,
    decision: "APPROVE" | "APPROVE_BOTH" | "REQUEST_CHANGES"
  ) => {
    const comment = (tk1Comments[groupId] || "").trim();
    if (decision === "REQUEST_CHANGES" && !comment) {
      setErrorMsg("กรุณาระบุเหตุผลหรือสิ่งที่ต้องแก้ไขในช่องความเห็นก่อนส่งกลับ");
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", groupId);
    fd.append("decision", decision);
    if (comment) fd.append("comment", comment);

    startTransition(async () => {
      const res = await instructorReviewTk1Action(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          decision === "APPROVE_BOTH"
            ? "ลงนามอนุมัติ ทค.1 ทั้งตำแหน่งประจำวิชาและหัวหน้าแผนกครบ 3/3 แล้ว! ปลดล็อกขั้นตอนสอบหัวข้อให้กลุ่มเรียบร้อย"
            : decision === "APPROVE"
            ? "อนุมัติ ทค.1 (ระดับประจำวิชา) เรียบร้อยแล้ว ส่งต่อคิวหัวหน้าแผนกวิชา (ด่าน 3/3)"
            : "ส่งคำร้อง ทค.1 กลับให้นักศึกษาแก้ไขเรียบร้อยแล้ว"
        );
        setExpandedTk1GroupId(null);
      }
    });
  };

  const handleInviteExpert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExpertId) {
      setErrorMsg("กรุณาเลือกอาจารย์ผู้เชี่ยวชาญที่ต้องการเชิญ");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", group.id);
    fd.append("expertId", selectedExpertId);
    fd.append("expertInviteDetails", expertInviteDetails);

    startTransition(async () => {
      const res = await studentInviteExpertAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ส่งคำเชิญอาจารย์ผู้เชี่ยวชาญเรียบร้อยแล้ว รอการตอบรับในระบบ");
        setExpertInviteDetails("");
      }
    });
  };

  const handleCancelOrReinviteExpert = () => {
    if (!confirm("ต้องการยกเลิกคำเชิญผู้เชี่ยวชาญเพื่อเลือกอาจารย์ท่านใหม่หรือไม่?")) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", group.id);

    startTransition(async () => {
      const res = await studentCancelOrReinviteExpertAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("รีเซ็ตคำเชิญเรียบร้อยแล้ว คุณสามารถเลือกเชิญอาจารย์ท่านอื่นได้ทันที");
      }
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
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setRejectingDefenseId(null);
        setSuccessMsg(
          response === "ACCEPT"
            ? "บันทึกการตอบรับเป็นกรรมการผู้เชี่ยวชาญเรียบร้อยแล้ว"
            : "ปฏิเสธคำเชิญเรียบร้อยแล้ว ระบบได้แจ้งเตือนนักศึกษาแล้ว"
        );
      }
    });
  };

  const handleRequestInstructorDefense = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!proposedDate) {
      setErrorMsg("กรุณาระบุวันและเวลาที่เสนอขอสอบ");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData(e.currentTarget);
    fd.set("groupId", group.id);
    fd.set("proposedDate", proposedDate);
    fd.set("room", proposedRoom);
    fd.set("instructorRequestDetails", proposedDetails);

    startTransition(async () => {
      const res = await studentRequestInstructorDefenseAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ยื่นคำร้องขอนัดสอบถึงอาจารย์ประจำวิชาเรียบร้อยแล้ว รอการยืนยันตาราง");
        setShowEditProposal(false);
      }
    });
  };

  const handleInstructorSchedule = (groupId: string) => {
    if (!schedulingDate) {
      setErrorMsg("กรุณาระบุวันและเวลาสอบที่กำหนด");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", groupId);
    fd.append("scheduledDate", schedulingDate);
    fd.append("room", schedulingRoom);
    fd.append("examNote", schedulingNote);
    if (schedulingExpertId) fd.append("expertId", schedulingExpertId);

    startTransition(async () => {
      const res = await instructorAdjustOrConfirmDefenseAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("ยืนยันกำหนดการสอบและแจ้งเตือนผู้เกี่ยวข้องเรียบร้อยแล้ว");
        setSchedulingGroupId(null);
        setSchedulingDate("");
        setSchedulingRoom("");
        setSchedulingNote("");
        setSchedulingExpertId("");
      }
    });
  };

  const handleRecordGrading = (groupId: string) => {
    if (gradingStatus === "CONDITIONAL_PASSED" && !gradingConditionNote.trim()) {
      setErrorMsg("กรุณาระบุเงื่อนไขหรือจุดที่นักศึกษาต้องแก้ไขให้เรียบร้อย");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", groupId);
    fd.append("status", gradingStatus);
    fd.append("examNote", gradingExamNote);
    fd.append("conditionNote", gradingConditionNote);

    startTransition(async () => {
      const res = await instructorRecordTopicDefenseAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg("บันทึกผลการสอบนำเสนอหัวข้อเรียบร้อยแล้ว");
        setGradingGroupId(null);
        setGradingExamNote("");
        setGradingConditionNote("");
      }
    });
  };

  const handleSubmitConditionRevision = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData(e.currentTarget);
    fd.set("groupId", group.id);
    fd.set("note", conditionNoteInput);

    startTransition(async () => {
      const res = await studentSubmitDefenseConditionAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          "ส่งเอกสารฉบับปรับปรุงตามเงื่อนไขเรียบร้อยแล้ว รออาจารย์ที่ปรึกษาตรวจรับรอง"
        );
        setConditionNoteInput("");
      }
    });
  };

  const handleAdvisorClearCondition = (groupId: string) => {
    if (
      !confirm(
        "ยืนยันการรับรองว่านักศึกษาได้แก้ไขเอกสารตามเงื่อนไขเรียบร้อยแล้ว และอนุมัติให้ผ่านการสอบหัวข้อสมบูรณ์?"
      )
    ) {
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const fd = new FormData();
    fd.append("groupId", groupId);

    startTransition(async () => {
      const res = await advisorClearDefenseConditionAction(fd);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(
          "รับรองการแก้ไขตามเงื่อนไขเรียบร้อยแล้ว! ปลดล็อกขั้นตอนถัดไปให้นักศึกษาแล้ว"
        );
      }
    });
  };

  // Instructor Filter Counters & Filtered List
  const matchesFilter = (g: any, f: InstructorFilter) => {
    const def = g.topicDefense;
    const tk1 = def?.tk1Status || "NOT_SUBMITTED";
    const st = def?.status;
    if (f === "TK1_PENDING") {
      return tk1 === "PENDING_INSTRUCTOR" || tk1 === "CHANGES_REQUESTED_INSTRUCTOR";
    }
    if (f === "DEFENSE_QUEUE") {
      return (
        tk1 === "APPROVED" &&
        !["PASSED", "CONDITIONAL_PASSED", "SCHEDULED", "REVISION_REQUIRED", "MISSED"].includes(
          st
        )
      );
    }
    if (f === "SCHEDULED") return st === "SCHEDULED";
    if (f === "PASSED") return st === "PASSED" || st === "CONDITIONAL_PASSED";
    if (f === "REVISION") return st === "REVISION_REQUIRED" || st === "MISSED";
    return true;
  };

  const filterCounts: Record<InstructorFilter, number> = {
    ALL: eligibleGroups.length,
    TK1_PENDING: eligibleGroups.filter((g) => matchesFilter(g, "TK1_PENDING")).length,
    DEFENSE_QUEUE: eligibleGroups.filter((g) => matchesFilter(g, "DEFENSE_QUEUE")).length,
    SCHEDULED: eligibleGroups.filter((g) => matchesFilter(g, "SCHEDULED")).length,
    PASSED: eligibleGroups.filter((g) => matchesFilter(g, "PASSED")).length,
    REVISION: eligibleGroups.filter((g) => matchesFilter(g, "REVISION")).length,
  };

  const filteredGroups = eligibleGroups.filter((g) => matchesFilter(g, activeFilter));

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
          <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
            ทค.1 & การสอบนำเสนอหัวข้อ (Proposal Approval & Topic Defense)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          การอนุมัติแบบ ทค.1 และสอบนำเสนอหัวข้อโครงงาน
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          ผ่านการอนุมัติ 3 ท่าน (อาจารย์ที่ปรึกษา ➔ อาจารย์ประจำวิชา ➔ หัวหน้าแผนก) เพื่อปลดล็อกการนัดสอบหัวข้อและกรรมการผู้เชี่ยวชาญ
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2 shadow-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span className="font-semibold">{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 shadow-xs">
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* =========================================================================
          SECTION A: INBOX คำเชิญเป็นกรรมการผู้เชี่ยวชาญ (สำหรับอาจารย์ / ADMIN)
         ========================================================================= */}
      {expertInvitations.length > 0 && (
        <div className="bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 border border-purple-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-purple-200/60">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-purple-950">
                  คำเชิญเป็นกรรมการผู้เชี่ยวชาญร่วมสอบหัวข้อ ({expertInvitations.length} รายการ)
                </h3>
                <p className="text-[11px] text-purple-800">
                  กลุ่มนักศึกษาได้เชิญให้ท่านร่วมเป็นคณะกรรมการสอบประเมินหัวข้อโครงงาน
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expertInvitations.map((inv) => (
              <div
                key={inv.id}
                className="bg-white/95 rounded-2xl p-4 border border-purple-100 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 font-mono">
                        {inv.group?.projectCode || "กลุ่มโครงงาน"}
                      </span>
                      {inv.group?.track && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          {getProgramLevelLabel(inv.group.track.level)} • {inv.group.track.majorName}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-bold text-slate-800 mt-1 line-clamp-2">
                      {inv.group?.titleTh}
                    </h4>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      inv.expertStatus === "ACCEPTED"
                        ? "bg-emerald-100 text-emerald-800"
                        : inv.expertStatus === "REJECTED"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {inv.expertStatus === "ACCEPTED"
                      ? "ตอบรับแล้ว ✓"
                      : inv.expertStatus === "REJECTED"
                      ? "ปฏิเสธคำเชิญ"
                      : "รอการตอบรับ ⏳"}
                  </span>
                </div>

                <div className="text-[11px] text-slate-600 space-y-1 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <p>
                    <strong className="text-slate-700">ที่ปรึกษา:</strong>{" "}
                    {inv.group?.advisor?.name || "-"}
                  </p>
                  <p>
                    <strong className="text-slate-700">สมาชิก:</strong>{" "}
                    {inv.group?.members?.map((m: any) => m.user?.name).join(", ")}
                  </p>
                  {inv.expertInviteDetails && (
                    <p className="text-purple-900 pt-1 border-t border-slate-200/60 italic">
                      &quot;{inv.expertInviteDetails}&quot;
                    </p>
                  )}
                  {inv.tk1FileUrl && (
                    <div className="pt-1">
                      <a
                        href={inv.tk1FileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline"
                      >
                        <FileText className="w-3 h-3" />
                        <span>เปิดดูแบบ ทค.1 ประกอบการตัดสินใจ</span>
                      </a>
                    </div>
                  )}
                </div>

                {inv.expertStatus === "PENDING" && (
                  <div className="space-y-2 pt-1">
                    {rejectingDefenseId === inv.id ? (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="ระบุเหตุผลที่ไม่สะดวก..."
                          className="w-full p-2 rounded-lg border border-rose-200 bg-white text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRejectingDefenseId(null)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold text-[11px]"
                          >
                            ยกเลิก
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleExpertRespond(inv.id, "REJECT", rejectReason)}
                            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]"
                          >
                            ยืนยันปฏิเสธ
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleExpertRespond(inv.id, "ACCEPT")}
                          className="flex-1 py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>ยอมรับคำเชิญ</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setRejectingDefenseId(inv.id);
                            setRejectReason("ติดภารกิจทางวิชาการ");
                          }}
                          className="py-2 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs transition"
                        >
                          <span>ไม่สะดวก</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION A2: ADVISOR CONDITIONAL PASS CLEARANCES (ที่ปรึกษารับรองงานแก้)
         ========================================================================= */}
      {advisorConditionalGroups.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-amber-200/70">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-amber-950">
                รออาจารย์ที่ปรึกษาตรวจรับรองการแก้ไขตามเงื่อนไข ({advisorConditionalGroups.length} กลุ่ม)
              </h3>
              <p className="text-[11px] text-amber-800">
                กลุ่มที่สอบหัวข้อผ่านแบบมีเงื่อนไขในความดูแลของท่าน — เมื่อตรวจสอบฉบับแก้ไขเรียบร้อยสามารถกดรับรองเพื่อปลดล็อกเล่มบทที่ 1-5 ได้ทันที
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {advisorConditionalGroups.map((cg) => {
              const def = cg.topicDefense;
              return (
                <div
                  key={cg.id}
                  className="bg-white rounded-2xl p-4 border border-amber-200 shadow-2xs space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono">
                          {cg.projectCode || "NO-CODE"}
                        </span>
                        {cg.track && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                            {getProgramLevelLabel(cg.track.level)} • {cg.track.majorName}
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-slate-900 mt-1">{cg.titleTh}</h4>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100 text-[11px] text-amber-950">
                    <strong>เงื่อนไขที่ต้องแก้:</strong>{" "}
                    {def?.conditionNote || def?.examNote || "ปรับปรุงเอกสารตามความเห็นกรรมการ"}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {def?.conditionFile ? (
                      <a
                        href={def.conditionFile}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>เปิดดูเอกสารฉบับปรับปรุง</span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        นักศึกษายังไม่อัปโหลดไฟล์ฉบับแก้ไข
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAdvisorClearCondition(cg.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>รับรองผ่านสมบูรณ์</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION A3: ADVISOR & EXPERT DEFENSE APPOINTMENTS (ตารางนัดสอบของอาจารย์)
         ========================================================================= */}
      {user.role === "ADVISOR" && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  ตารางนัดหมายและสถานะสอบหัวข้อที่ท่านเกี่ยวข้อง (ที่ปรึกษา & กรรมการผู้เชี่ยวชาญ)
                </h3>
                <p className="text-[11px] text-slate-500">
                  รวมทุกรายการที่ท่านเป็นอาจารย์ที่ปรึกษาของกลุ่ม หรือตอบรับเป็นกรรมการผู้เชี่ยวชาญร่วมสอบหัวข้อ
                </p>
              </div>
            </div>
          </div>

          {(() => {
            const myDefenseGroups = eligibleGroups.filter(
              (g) =>
                g.advisorId === user.id ||
                (g.topicDefense?.expertId === user.id &&
                  g.topicDefense?.expertStatus !== "REJECTED")
            );

            if (myDefenseGroups.length === 0) {
              return (
                <div className="p-8 text-center text-xs text-slate-400">
                  ยังไม่มีกลุ่มโครงงานในความดูแลหรือรายการที่ท่านเป็นกรรมการผู้เชี่ยวชาญ
                </div>
              );
            }

            return (
              <div className="space-y-3">
                {myDefenseGroups.map((g) => {
                  const def = g.topicDefense;
                  const isMyAdvisee = g.advisorId === user.id;
                  const isMyExpertRole = def?.expertId === user.id;
                  const tk1 = def?.tk1Status || "NOT_SUBMITTED";
                  const st = def?.status || "WAITING_TK1";

                  return (
                    <div
                      key={g.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-slate-50/40 hover:bg-white transition space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-800 font-mono">
                              {g.projectCode || "NO-CODE"}
                            </span>
                            {isMyAdvisee && (
                              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                                👨‍🏫 ในฐานะ: อาจารย์ที่ปรึกษา
                              </span>
                            )}
                            {isMyExpertRole && (
                              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                🎓 ในฐานะ: กรรมการผู้เชี่ยวชาญ (
                                {def?.expertStatus === "ACCEPTED"
                                  ? "ตอบรับแล้ว ✓"
                                  : def?.expertStatus === "REJECTED"
                                  ? "ปฏิเสธ"
                                  : "รอตอบรับ"}
                                )
                              </span>
                            )}
                            {g.track && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1.5">{g.titleTh}</h4>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                              st === "PASSED"
                                ? "bg-emerald-100 text-emerald-800"
                                : st === "CONDITIONAL_PASSED"
                                ? "bg-amber-100 text-amber-800"
                                : st === "SCHEDULED"
                                ? "bg-blue-100 text-blue-800"
                                : st === "INSTRUCTOR_REQUESTED"
                                ? "bg-indigo-100 text-indigo-800"
                                : st === "REVISION_REQUIRED" || st === "MISSED"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-slate-200/80 text-slate-700"
                            }`}
                          >
                            {st === "PASSED"
                              ? "✓ สอบผ่านสมบูรณ์"
                              : st === "CONDITIONAL_PASSED"
                              ? "⚠️ ผ่านแบบมีเงื่อนไข"
                              : st === "SCHEDULED"
                              ? "📅 ยืนยันตารางสอบแล้ว"
                              : st === "INSTRUCTOR_REQUESTED"
                              ? "⏳ ยื่นขอวันสอบแล้ว (รอประจำวิชาเคาะ)"
                              : st === "REVISION_REQUIRED"
                              ? "🔄 สอบแก้ตัว"
                              : st === "MISSED"
                              ? "⏳ ขาดสอบ / นัดใหม่"
                              : tk1 === "APPROVED"
                              ? "ทค.1 ผ่านครบ 3/3 • รอนัดสอบ"
                              : tk1 === "PENDING_DEPT_HEAD"
                              ? "ทค.1: รอหัวหน้าแผนก (3/3)"
                              : tk1 === "PENDING_INSTRUCTOR"
                              ? "ทค.1: รอประจำวิชา (2/3)"
                              : "ทค.1: รอนักศึกษายื่น"}
                          </span>

                          <Link
                            href={`/projects/${g.id}`}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100"
                          >
                            ดูแฟ้มกลุ่ม →
                          </Link>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 text-slate-600">
                        <div>
                          <strong className="text-slate-700">วันและเวลาสอบ:</strong>{" "}
                          {def?.scheduledDate ? (
                            <span className="text-emerald-700 font-bold">
                              📅{" "}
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
                          <span className="font-semibold text-slate-800">{def?.room || "-"}</span>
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

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          สมาชิก:{" "}
                          {g.members
                            ?.map((m: any) => m.user?.name)
                            .filter(Boolean)
                            .join(", ") || "-"}
                        </span>
                        <div className="flex items-center gap-3">
                          {def?.tk1FileUrl && (
                            <a
                              href={def.tk1FileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-indigo-700 hover:underline flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>เปิดดูไฟล์ ทค.1</span>
                            </a>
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
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* =========================================================================
          SECTION B: STUDENT VIEW (นักศึกษา)
         ========================================================================= */}
      {user.role === "STUDENT" && (
        <div className="space-y-6">
          {/* Case 1: No Group or No Advisor Yet */}
          {!group?.advisorId || !group.isLocked ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-xs">
              <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <Lock className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800 mb-1">
                ยังไม่ถึงขั้นตอนยื่นแบบ ทค.1 และสอบเสนอหัวข้อ
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">
                คุณต้องจัดตั้งกลุ่มและให้อาจารย์ที่ปรึกษากดยืนยันตอบรับในระบบให้เรียบร้อยก่อน (ถือเป็นผู้อนุมัติ ทค.1 ด่านที่ 1/3) จึงจะสามารถยื่นขออนุมัติหัวข้อต่ออาจารย์ประจำวิชาและหัวหน้าแผนกได้
              </p>
              <Link
                href="/group"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs"
              >
                <span>ไปยังหน้าจัดกลุ่มและเลือกที่ปรึกษา</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              {/* -------------------- PROJECT TITLE CARD (Editable until Defense PASSED) -------------------- */}
              <div className="bg-white border border-slate-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                        {group.projectCode || "PROJECT"}
                      </span>
                      {!isDefensePassed ? (
                        !isEditingTitle && (
                          <button
                            type="button"
                            onClick={() => setIsEditingTitle(true)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-0.5 rounded-lg transition"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>แก้ไขชื่อโครงงาน (แก้ได้จนกว่าจะสอบผ่าน ทค.1)</span>
                          </button>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                          <Lock className="w-3 h-3" />
                          <span>ล็อกชื่อโครงงานแล้ว (ผ่าน ทค.1 สมบูรณ์)</span>
                        </span>
                      )}
                    </div>

                    {!isEditingTitle && (
                      <div>
                        <h3 className="text-lg font-black text-slate-900 leading-snug">
                          {group.titleTh}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          {group.titleEn || "-"}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {isEditingTitle && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      const fd = new FormData(e.currentTarget);
                      startTransition(async () => {
                        const res = await updateProjectGroupAction(fd);
                        if (res?.error) {
                          setErrorMsg(res.error);
                        } else {
                          setSuccessMsg("อัปเดตชื่อโครงงานภาษาไทยและภาษาอังกฤษเรียบร้อยแล้ว");
                          setIsEditingTitle(false);
                        }
                      });
                    }}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                  >
                    <input type="hidden" name="groupId" value={group.id} />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ชื่อโครงงานภาษาไทย *
                        </label>
                        <input
                          type="text"
                          name="titleTh"
                          defaultValue={group.titleTh}
                          required
                          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          ชื่อโครงงานภาษาอังกฤษ (เฉพาะภาษาอังกฤษ) *
                        </label>
                        <input
                          type="text"
                          name="titleEn"
                          defaultValue={group.titleEn || ""}
                          required
                          pattern="^(?=.*[A-Za-z])[A-Za-z0-9\s.,:;'&quot;+()\-_/&amp;@#%?!]+$"
                          title="กรุณากรอกเฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และเครื่องหมายวรรคตอนทั่วไปเท่านั้น (ห้ามใช้ภาษาไทยหรือภาษาอื่น)"
                          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingTitle(false)}
                        className="px-3.5 py-1.5 rounded-xl font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-4 py-1.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 shadow-2xs"
                      >
                        {isPending ? "กำลังบันทึก..." : "บันทึกชื่อโครงงาน"}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* -------------------- STAGE 1: ทค.1 3-APPROVER GATE -------------------- */}
              <div
                className={`rounded-3xl p-5 md:p-6 border shadow-xs space-y-5 ${
                  isTk1Approved
                    ? "bg-emerald-50/50 border-emerald-200"
                    : isTk1ChangesRequested
                    ? "bg-rose-50/40 border-rose-200"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                        ด่านที่ 1: คำร้องแบบเสนอหัวข้อ (ทค.1)
                      </span>
                      {group.track && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          {getProgramLevelLabel(group.track.level)} • {group.track.majorName} ({totalWeeks} สัปดาห์)
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-black text-slate-800 mt-1.5">
                      สถานะการอนุมัติแบบเสนอหัวข้อ (3 ผู้อนุมัติ)
                    </h3>
                  </div>

                  {isTk1Approved ? (
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>อนุมัติครบ 3/3 ท่าน ✓</span>
                    </span>
                  ) : isTk1PendingDeptHead ? (
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-violet-100 text-violet-800 border border-violet-200">
                      ⏳ รอหัวหน้าแผนกวิชาลงนาม (2/3)
                    </span>
                  ) : isTk1PendingInstructor ? (
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 border border-amber-200">
                      ⏳ รออาจารย์ประจำวิชาตรวจสอบ (1/3)
                    </span>
                  ) : isTk1ChangesRequested ? (
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-rose-100 text-rose-800 border border-rose-200">
                      ⚠️ ถูกส่งกลับแก้ไข
                    </span>
                  ) : (
                    <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200">
                      รอส่งแบบ ทค.1 เสนอหัวข้อ
                    </span>
                  )}
                </div>

                {/* 3-Approver Horizontal Stepper */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {/* Approver 1: Advisor */}
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center font-black shrink-0">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block font-bold">1/3 อาจารย์ที่ปรึกษา</span>
                      <span className="text-[11px] text-emerald-700 block truncate">
                        {group.advisor?.name || "-"} (ตอบรับกลุ่ม ✓)
                      </span>
                    </div>
                  </div>

                  {/* Approver 2: Course Instructor */}
                  <div
                    className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                      isTk1PendingDeptHead || isTk1Approved
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                        ? "bg-rose-50 border-rose-200 text-rose-900"
                        : isTk1PendingInstructor
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : "bg-slate-50 border-slate-200 text-slate-500"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-black shrink-0 ${
                        isTk1PendingDeptHead || isTk1Approved
                          ? "bg-emerald-500 text-white"
                          : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                          ? "bg-rose-500 text-white"
                          : isTk1PendingInstructor
                          ? "bg-amber-500 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {isTk1PendingDeptHead || isTk1Approved ? <Check className="w-4 h-4" /> : "2"}
                    </div>
                    <div className="min-w-0">
                      <span className="block font-bold">2/3 อาจารย์ประจำวิชา</span>
                      <span className="text-[11px] block truncate">
                        {isTk1PendingDeptHead || isTk1Approved
                          ? `${group.track?.instructor?.name || "ประจำวิชา"} (อนุมัติ ✓)`
                          : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                          ? "ส่งกลับให้แก้ไข ทค.1"
                          : isTk1PendingInstructor
                          ? `รอ ${group.track?.instructor?.name || "ประจำวิชา"} ตรวจ`
                          : "รอนักศึกษายื่นคำร้อง"}
                      </span>
                    </div>
                  </div>

                  {/* Approver 3: Department Head */}
                  <div
                    className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                      isTk1Approved
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                        ? "bg-rose-50 border-rose-200 text-rose-900"
                        : isTk1PendingDeptHead
                        ? "bg-violet-50 border-violet-200 text-violet-900"
                        : "bg-slate-50 border-slate-200 text-slate-400"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-black shrink-0 ${
                        isTk1Approved
                          ? "bg-emerald-500 text-white"
                          : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                          ? "bg-rose-500 text-white"
                          : isTk1PendingDeptHead
                          ? "bg-violet-600 text-white"
                          : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {isTk1Approved ? <Check className="w-4 h-4" /> : "3"}
                    </div>
                    <div className="min-w-0">
                      <span className="block font-bold">3/3 หัวหน้าแผนกวิชา</span>
                      <span className="text-[11px] block truncate">
                        {isTk1Approved
                          ? "ลงนามอนุมัติครบ ✓"
                          : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                          ? "ส่งกลับให้แก้ไข ทค.1"
                          : isTk1PendingDeptHead
                          ? "รอหัวหน้าแผนกลงนาม"
                          : "รอผ่านด่าน 2/3"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Rejection Notice Banner */}
                {isTk1ChangesRequested && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                    <strong className="font-black flex items-center gap-1.5 text-rose-950">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      คำร้อง ทค.1 ถูกส่งกลับแก้ไขโดย
                      {tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                        ? "หัวหน้าแผนกวิชา"
                        : "อาจารย์ประจำวิชา"}
                      :
                    </strong>
                    <p className="pl-5 text-rose-800 whitespace-pre-wrap">
                      {defense?.tk1DeptHeadComment ||
                        defense?.tk1InstructorComment ||
                        "โปรดปรับปรุงเอกสารและยื่นใหม่อีกครั้ง"}
                    </p>
                  </div>
                )}

                {/* Pending / Approved Summary OR Submission Form */}
                {isTk1PendingInstructor || isTk1PendingDeptHead || isTk1Approved ? (
                  <div className="p-4 rounded-2xl bg-white/90 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <span className="font-bold text-slate-800 block">
                        สาระสำคัญที่ยื่นใน ทค.1:
                      </span>
                      <p className="text-slate-600">
                        {defense?.tk1Note || "ยื่นขออนุมัติหัวข้อโครงงานตามแบบ ทค.1"}
                      </p>
                    </div>
                    {defense?.tk1FileUrl ? (
                      <a
                        href={defense.tk1FileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-100"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>เปิดดูเอกสาร ทค.1 ({defense.tk1FileName || "PDF/DOCX"})</span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">ไม่ได้แนบไฟล์เอกสาร</span>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitTk1}
                    className="bg-slate-50/80 border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-black text-slate-800 flex items-center gap-2">
                        <Upload className="w-4 h-4 text-indigo-600" />
                        <span>
                          {isTk1ChangesRequested
                            ? "แก้ไขและยื่นคำร้อง ทค.1 ใหม่"
                            : "ยื่นคำร้องขออนุมัติแบบเสนอหัวข้อ (ทค.1)"}
                        </span>
                      </h4>
                      {defense?.tk1FileUrl && (
                        <a
                          href={defense.tk1FileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-indigo-600 hover:underline flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>ดูไฟล์เดิมที่แนบไว้</span>
                        </a>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          แนบไฟล์แบบเสนอหัวข้อ ทค.1 (.pdf หรือ .docx)
                        </label>
                        <input
                          type="file"
                          name="file"
                          accept=".pdf,.docx"
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          ขนาดไฟล์ไม่เกิน 25 MB (รองรับ PDF และ DOCX)
                        </p>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          สรุปขอบเขตโครงงาน / คำชี้แจงประกอบคำร้อง ทค.1
                        </label>
                        <textarea
                          rows={2}
                          value={tk1NoteInput}
                          onChange={(e) => setTk1NoteInput(e.target.value)}
                          placeholder="เช่น ขออนุมัติหัวข้อโครงงาน พร้อมขอบเขตและวัตถุประสงค์ตามไฟล์แนบ"
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {isPending
                            ? "กำลังบันทึก..."
                            : isTk1ChangesRequested
                            ? "ส่งแก้ไขคำร้อง ทค.1 ใหม่"
                            : "ยื่นขออนุมัติ ทค.1 (ส่งให้อาจารย์ประจำวิชา)"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* -------------------- STAGE 2: TOPIC DEFENSE GATE -------------------- */}
              {!isTk1Approved ? (
                <div className="bg-slate-50 border border-slate-200 border-dashed rounded-3xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200/80 text-slate-500 flex items-center justify-center mx-auto">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800">
                    ด่านที่ 2: การสอบนำเสนอหัวข้อ (ล็อกรอผลอนุมัติ ทค.1)
                  </h3>
                  <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                    ระบบจะปลดล็อกสิทธิ์การเชิญอาจารย์ผู้เชี่ยวชาญและนัดสอบหัวข้อให้โดยอัตโนมัติ เมื่อแบบ ทค.1 ได้รับความเห็นชอบครบทั้ง 3 ท่าน (อาจารย์ที่ปรึกษา ✓ ➔ อาจารย์ประจำวิชา ➔ หัวหน้าแผนก)
                  </p>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-600">
                    <Info className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      แนวทางนัดสอบของสาขานี้:{" "}
                      {schedulingMode === "INSTRUCTOR_FIRST"
                        ? "อาจารย์ประจำวิชานัดหมายตารางสอบรอบแรกให้"
                        : "นักศึกษาเชิญผู้เชี่ยวชาญและยื่นเสนอวันสอบเอง"}
                    </span>
                  </div>
                </div>
              ) : isDefensePassed ? (
                /* Case 2: Passed Defense 100% */
                <div className="bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200 rounded-3xl p-6 md:p-8 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-md">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                          ผ่านการสอบหัวข้อเรียบร้อยแล้ว
                        </span>
                        <h3 className="text-xl font-black text-slate-800 mt-1">
                          ผ่านการสอบนำเสนอหัวข้อแล้ว 🎉
                        </h3>
                      </div>
                    </div>
                    <span className="text-xs text-emerald-800 font-semibold bg-white/90 px-3 py-1.5 rounded-xl border border-emerald-200 shadow-2xs">
                      อนุมัติสมบูรณ์ (ปลดล็อกขั้นตอนถัดไปแล้ว)
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/90 border border-emerald-200 mb-5 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <span className="text-slate-400 block font-medium">อาจารย์ที่ปรึกษา:</span>
                      <strong className="text-slate-800">{group.advisor?.name || "-"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">อาจารย์ผู้เชี่ยวชาญ:</span>
                      <strong className="text-purple-800">
                        {defense?.expert?.name || "คณะกรรมการประจำวิชา"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">วันที่อนุมัติ:</span>
                      <strong className="text-emerald-700">
                        {defense?.examinedAt
                          ? new Date(defense.examinedAt).toLocaleDateString("th-TH", {
                              day: "numeric",
                              month: "short",
                              year: "2-digit",
                            })
                          : "เรียบร้อยแล้ว"}
                      </strong>
                    </div>
                  </div>

                  {defense?.examNote && (
                    <div className="p-4 rounded-2xl bg-white/80 border border-emerald-200 mb-6 text-xs text-slate-700">
                      <strong className="block font-bold text-emerald-950 mb-1">
                        บันทึก/ข้อเสนอแนะจากคณะกรรมการ:
                      </strong>
                      <p className="whitespace-pre-wrap">{defense.examNote}</p>
                    </div>
                  )}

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
                /* Case 3: Conditional Pass (รอส่งและตรวจงานแก้ไข) */
                <div className="bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 border border-amber-300 rounded-3xl p-6 md:p-8 shadow-xs space-y-6">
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

                    <span className="text-xs font-bold text-amber-900 bg-white/90 px-3 py-1.5 rounded-xl border border-amber-300 inline-block shadow-2xs">
                      ไม่ต้องสอบใหม่ • ต้องส่งเอกสารแก้ไขให้อาจารย์ที่ปรึกษารับรอง
                    </span>
                  </div>

                  {/* Condition Note from Committee */}
                  <div className="p-4 rounded-2xl bg-white border border-amber-300 text-xs text-slate-800 shadow-2xs space-y-1.5">
                    <strong className="font-black text-amber-900 text-xs flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-amber-600" />
                      <span>เงื่อนไขและข้อกำหนดที่คณะกรรมการสั่งให้แก้ไข:</span>
                    </strong>
                    <p className="whitespace-pre-wrap leading-relaxed text-slate-700 pl-5">
                      {defense?.conditionNote ||
                        defense?.examNote ||
                        "โปรดปรับปรุงเอกสาร ทค.1 ตามคำแนะนำของกรรมการ"}
                    </p>
                  </div>

                  {/* Revision Upload Form */}
                  <form
                    onSubmit={handleSubmitConditionRevision}
                    className="bg-white/90 rounded-2xl p-5 border border-amber-200 shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <Upload className="w-4 h-4 text-amber-600" />
                        <span>ส่งเอกสาร ทค.1 ฉบับปรับปรุงตามเงื่อนไข</span>
                      </h4>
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
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          เลือกไฟล์เอกสารฉบับแก้ไข (.pdf หรือ .docx) *
                        </label>
                        <input
                          type="file"
                          name="file"
                          required={!defense?.conditionFile}
                          accept=".pdf,.docx"
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          สรุปประเด็นที่ได้ทำการแก้ไข (หมายเหตุ)
                        </label>
                        <input
                          type="text"
                          value={conditionNoteInput}
                          onChange={(e) => setConditionNoteInput(e.target.value)}
                          placeholder="เช่น แก้ไขขอบเขตข้อ 3.2 และตารางงบประมาณเรียบร้อยแล้ว"
                          className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <p className="text-[11px] text-slate-500">
                        เมื่อส่งแล้ว อาจารย์ที่ปรึกษาจะเข้ามารับรองการแก้ไขเพื่อปลดล็อกสมบูรณ์
                      </p>
                      <button
                        type="submit"
                        disabled={isPending}
                        className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition"
                      >
                        {isPending ? "กำลังบันทึก..." : "อัปโหลดเอกสารฉบับแก้ไข"}
                      </button>
                    </div>
                  </form>
                </div>
              ) : isWaitingInstructorFirst ? (
                /* Case 4A: INSTRUCTOR_FIRST Track Round 1 Waiting for Instructor Schedule */
                <div className="bg-gradient-to-br from-indigo-50 via-blue-50 to-slate-50 border border-indigo-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                        <Calendar className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          รูปแบบ: อาจารย์ประจำวิชานัดหมายตารางสอบให้
                        </span>
                        <h3 className="text-lg font-black text-slate-900 mt-1">
                          ทค.1 อนุมัติครบ 3 ท่านแล้ว • รออาจารย์ประจำวิชาประกาศตารางสอบหัวข้อ
                        </h3>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed bg-white/80 p-4 rounded-2xl border border-indigo-100">
                    สำหรับหลักสูตร <strong>{group.track?.majorName}</strong> ในการสอบรอบปกติ{" "}
                    <strong>{group.track?.instructor?.name || "อาจารย์ประจำวิชา"}</strong>{" "}
                    จะเป็นผู้กำหนดวัน เวลา ห้องสอบ และมอบหมายอาจารย์ผู้เชี่ยวชาญให้ในระบบโดยตรง{" "}
                    (หากกลุ่มสอบไม่ทันตามรอบที่กำหนด หรือต้องสอบแก้ตัว ระบบจะปลดล็อกแบบฟอร์มให้นักศึกษาเชิญผู้เชี่ยวชาญและยื่นขอวันสอบใหม่เองได้ทันที)
                  </p>
                </div>
              ) : (
                /* Case 4B: Active Student Booking Pipeline (STUDENT_BOOKING or Round 2+ Revision/Missed or Scheduled) */
                <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                    <div>
                      <h3 className="text-base font-black text-slate-800">
                        ด่านที่ 2: นัดหมายสอบนำเสนอหัวข้อ
                      </h3>
                      <p className="text-xs text-slate-500">
                        {schedulingMode === "INSTRUCTOR_FIRST"
                          ? "โหมดนัดสอบรอบแก้ตัว/เพิ่มเติม: นักศึกษาสามารถเชิญผู้เชี่ยวชาญและยื่นขอวันสอบใหม่ได้"
                          : "โหมดนัดสอบด้วยตนเอง: เชิญอาจารย์ผู้เชี่ยวชาญ ➔ เสนอวัน/ห้องสอบ ➔ อาจารย์ประจำวิชาเคาะตาราง"}
                      </p>
                    </div>
                    {attemptNumber > 1 && (
                      <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                        การสอบรอบที่ {attemptNumber}
                      </span>
                    )}
                  </div>

                  {/* If Revision Required or Missed: Show Warning Banner */}
                  {isRevisionOrMissed && (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-xs text-rose-900 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-black flex items-center gap-2 text-rose-950">
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                          <span>
                            {isMissed
                              ? "แจ้งสถานะรอบก่อนหน้า: สอบไม่ทัน / ขาดสอบ ⏳"
                              : "ผลการสอบรอบก่อนหน้า: ให้ปรับปรุงแก้ไข / สอบแก้ตัว ⚠️"}
                          </span>
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-200 text-rose-900">
                          ปลดล็อกนัดสอบรอบใหม่แล้ว
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {defense?.examNote ||
                          "คณะกรรมการเปิดสิทธิ์ให้กลุ่มเชิญผู้เชี่ยวชาญและยื่นขอนัดสอบใหม่"}
                      </p>
                      {(isExpertAccepted || isExpertPending) && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={handleCancelOrReinviteExpert}
                            className="text-xs font-bold text-rose-700 underline hover:text-rose-900"
                          >
                            ต้องการเปลี่ยนอาจารย์ผู้เชี่ยวชาญสำหรับรอบนี้หรือไม่? คลิกที่นี่
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step Flow Indicators */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div
                      className={`p-3.5 rounded-2xl border text-xs flex items-center gap-3 transition ${
                        isExpertAccepted || isScheduled
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : isExpertPending
                          ? "bg-purple-50 border-purple-200 text-purple-900"
                          : "bg-indigo-50 border-indigo-200 text-indigo-900 font-bold"
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                          isExpertAccepted || isScheduled
                            ? "bg-emerald-500 text-white"
                            : "bg-indigo-600 text-white"
                        }`}
                      >
                        {isExpertAccepted || isScheduled ? <Check className="w-4 h-4" /> : "1"}
                      </div>
                      <div>
                        <span className="block font-bold">เชิญอาจารย์ผู้เชี่ยวชาญ</span>
                        <span className="text-[10px] text-slate-500">
                          {isExpertAccepted || isScheduled
                            ? `ตอบรับแล้ว (${defense?.expert?.name || "ตามประกาศประจำวิชา"})`
                            : isExpertPending
                            ? "รอการตอบรับ"
                            : "เลือกอาจารย์ในแผนก"}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`p-3.5 rounded-2xl border text-xs flex items-center gap-3 transition ${
                        isInstructorRequested || isScheduled
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : isExpertAccepted
                          ? "bg-indigo-50 border-indigo-200 text-indigo-900 font-bold"
                          : "bg-slate-50 border-slate-200 text-slate-400"
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                          isInstructorRequested || isScheduled
                            ? "bg-emerald-500 text-white"
                            : isExpertAccepted
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {isInstructorRequested || isScheduled ? <Check className="w-4 h-4" /> : "2"}
                      </div>
                      <div>
                        <span className="block font-bold">ยื่นขอสอบต่อประจำวิชา</span>
                        <span className="text-[10px]">
                          {isScheduled
                            ? "เคาะตารางแล้ว"
                            : isInstructorRequested
                            ? "ยื่นแล้ว รอเคาะตาราง"
                            : isExpertAccepted
                            ? "ปลดล็อกให้ยื่นขอได้"
                            : "ล็อก (รอขั้นตอนที่ 1)"}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`p-3.5 rounded-2xl border text-xs flex items-center gap-3 transition ${
                        isScheduled
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900 font-bold"
                          : "bg-slate-50 border-slate-200 text-slate-400"
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                          isScheduled ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"
                        }`}
                      >
                        {isScheduled ? <Check className="w-4 h-4" /> : "3"}
                      </div>
                      <div>
                        <span className="block font-bold">เข้าสอบตามตารางนัด</span>
                        <span className="text-[10px]">
                          {isScheduled ? "มีตารางสอบเป็นทางการ" : "รออาจารย์เคาะวัน"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ================= STEP 1: INVITE EXPERT (Skip form if already SCHEDULED) ================= */}
                  {!isExpertAccepted && !isScheduled ? (
                    <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 md:p-6 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200/80">
                        <div className="flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-indigo-600" />
                          <h3 className="text-sm font-black text-slate-800">
                            ขั้นตอนที่ 1: เชิญอาจารย์ผู้เชี่ยวชาญร่วมเป็นกรรมการสอบ
                          </h3>
                        </div>
                        {isExpertPending && (
                          <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                            รออาจารย์ตอบรับ ⏳
                          </span>
                        )}
                      </div>

                      {defense?.expertRejectReason && !isExpertPending && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          <strong>หมายเหตุคำเชิญครั้งก่อน:</strong>{" "}
                          อาจารย์ไม่สะดวกรับคำเชิญ ({defense.expertRejectReason}) กรุณาเลือกเชิญอาจารย์ท่านอื่น
                        </div>
                      )}

                      {isExpertPending ? (
                        <div className="bg-white p-4 rounded-xl border border-amber-200 space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="text-xs text-slate-500">อาจารย์ผู้เชี่ยวชาญที่ส่งคำเชิญ:</p>
                              <h4 className="text-sm font-bold text-purple-900 mt-0.5">
                                {defense?.expert?.name || "อาจารย์ผู้เชี่ยวชาญ"}
                              </h4>
                              {defense?.expertInviteDetails && (
                                <p className="text-xs text-slate-600 mt-2 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                  &quot;{defense.expertInviteDetails}&quot;
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={handleCancelOrReinviteExpert}
                              className="text-xs font-bold text-rose-600 hover:text-rose-800 underline"
                            >
                              ยกเลิก / เปลี่ยนอาจารย์
                            </button>
                          </div>
                          <p className="text-[11px] text-amber-800">
                            * เมื่ออาจารย์ผู้เชี่ยวชาญกดตอบรับในระบบแล้ว ระบบจะปลดล็อกขั้นตอนที่ 2 ให้ท่านยื่นขอนัดสอบต่ออาจารย์ประจำวิชาได้ทันที
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={handleInviteExpert} className="space-y-4 text-xs">
                          <p className="text-slate-600 leading-relaxed">
                            เลือกอาจารย์ในแผนกที่มีความเชี่ยวชาญสอดคล้องกับโครงงานของท่าน เพื่อร่วมเป็นกรรมการสอบ 3 ท่าน (อาจารย์ที่ปรึกษาของกลุ่มและอาจารย์ประจำวิชาทุกระดับจะไม่ปรากฏในตัวเลือก)
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                เลือกอาจารย์ผู้เชี่ยวชาญ *
                              </label>
                              <select
                                value={selectedExpertId}
                                onChange={(e) => setSelectedExpertId(e.target.value)}
                                required
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-medium"
                              >
                                <option value="">-- โปรดเลือกอาจารย์ --</option>
                                {availableExperts.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} {t.expertise ? `(${t.expertise})` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                รายละเอียดคำเชิญ / บันทึกการประสานงาน
                              </label>
                              <input
                                type="text"
                                value={expertInviteDetails}
                                onChange={(e) => setExpertInviteDetails(e.target.value)}
                                placeholder="เช่น โครงงานด้าน IoT ต้องการขอให้อาจารย์ช่วยตรวจความถูกต้อง"
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="submit"
                              disabled={isPending}
                              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {isPending ? "กำลังส่งคำเชิญ..." : "ส่งคำเชิญอาจารย์ผู้เชี่ยวชาญ"}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ) : isExpertAccepted ? (
                    <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold">
                          <Check className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                            อาจารย์ผู้เชี่ยวชาญตอบรับแล้ว
                          </span>
                          <strong className="text-emerald-950 text-sm">
                            {defense?.expert?.name}
                          </strong>
                        </div>
                      </div>
                      {!isScheduled && !isInstructorRequested ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={handleCancelOrReinviteExpert}
                          className="text-xs font-bold text-slate-500 hover:text-rose-600 underline"
                        >
                          เปลี่ยนอาจารย์ผู้เชี่ยวชาญ
                        </button>
                      ) : isInstructorRequested && !isScheduled ? (
                        <span className="text-[11px] font-semibold text-emerald-800 bg-white/80 px-2.5 py-1 rounded-lg border border-emerald-200">
                          🔒 ล็อกผู้เชี่ยวชาญแล้ว (อยู่ระหว่างรอยืนยันตารางสอบ)
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* ================= STEP 2: SCHEDULED OR REQUEST INSTRUCTOR ================= */}
                  {(isExpertAccepted || isScheduled) && (
                    <div className="space-y-4">
                      {isScheduled ? (
                        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 shadow-md space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                              <h3 className="text-base font-black">
                                กำหนดการสอบนำเสนอหัวข้ออย่างเป็นทางการ (Official Schedule)
                              </h3>
                            </div>
                            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                              ยืนยันตารางเรียบร้อยแล้ว
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                              <span className="text-slate-400 block mb-1">วันและเวลาสอบ:</span>
                              <strong className="text-sm text-emerald-300 block">
                                {defense?.scheduledDate
                                  ? new Date(defense.scheduledDate).toLocaleString("th-TH", {
                                      dateStyle: "medium",
                                      timeStyle: "short",
                                    })
                                  : "-"}
                              </strong>
                            </div>
                            <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                              <span className="text-slate-400 block mb-1">สถานที่ / ห้องสอบ:</span>
                              <strong className="text-sm text-white block">
                                {defense?.room || "ห้องสอบโครงงาน"}
                              </strong>
                            </div>
                            <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                              <span className="text-slate-400 block mb-1">คณะกรรมการสอบ 3 ท่าน:</span>
                              <p className="text-[11px] text-slate-200">
                                1. {group.track?.instructor?.name?.split(" ")[0] || "ประจำวิชา"} • 2.{" "}
                                {group.advisor?.name?.split(" ")[0] || "ที่ปรึกษา"} • 3.{" "}
                                {defense?.expert?.name?.split(" ")[0] || "ผู้เชี่ยวชาญ"}
                              </p>
                            </div>
                          </div>

                          {defense?.examNote && (
                            <p className="text-xs text-slate-300 bg-white/5 p-3 rounded-xl border border-white/10">
                              <strong>คำชี้แจงจากอาจารย์:</strong> {defense.examNote}
                            </p>
                          )}

                          {defense?.presentationUrl && (
                            <div className="pt-1">
                              <a
                                href={defense.presentationUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-300 hover:underline"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>เปิดดูไฟล์สไลด์ / เอกสารประกอบการสอบ</span>
                              </a>
                            </div>
                          )}
                        </div>
                      ) : isInstructorRequested && !showEditProposal ? (
                        <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-5 space-y-3 text-xs">
                          <div className="flex items-center justify-between pb-2 border-b border-indigo-200">
                            <div className="flex items-center gap-2 text-indigo-900 font-bold">
                              <Clock className="w-4 h-4 text-indigo-600" />
                              <span>ยื่นคำร้องขอนัดสอบถึงอาจารย์ประจำวิชาแล้ว (รอเคาะตาราง)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setProposedDate(toLocalDateTimeInputValue(defense?.proposedDate));
                                setProposedRoom(defense?.room || "");
                                setProposedDetails(defense?.instructorRequestDetails || "");
                                setShowEditProposal(true);
                              }}
                              className="font-bold text-indigo-600 hover:underline flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>แก้ไขข้อมูลที่ขอ</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                            <div>
                              <span className="text-slate-400 block">วันและเวลาที่เสนอ:</span>
                              <strong className="text-indigo-950">
                                {defense?.proposedDate
                                  ? new Date(defense.proposedDate).toLocaleString("th-TH")
                                  : "-"}
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-400 block">ห้องสอบ / สถานที่:</span>
                              <strong>{defense?.room || "-"}</strong>
                            </div>
                            {defense?.instructorRequestDetails && (
                              <div className="sm:col-span-2">
                                <span className="text-slate-400 block">รายละเอียดการประสานงาน:</span>
                                <p className="italic">{defense.instructorRequestDetails}</p>
                              </div>
                            )}
                            {defense?.presentationUrl && (
                              <div className="sm:col-span-2">
                                <a
                                  href={defense.presentationUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:underline"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>เปิดดูไฟล์สไลด์ที่แนบไว้</span>
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <form
                          onSubmit={handleRequestInstructorDefense}
                          className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 space-y-4 text-xs"
                        >
                          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                              <CalendarCheck className="w-4 h-4 text-indigo-600" />
                              <h3 className="text-sm font-black text-slate-800">
                                ขั้นตอนที่ 2: ยื่นขอนัดสอบต่ออาจารย์ประจำวิชา
                              </h3>
                            </div>
                            {showEditProposal && (
                              <button
                                type="button"
                                onClick={() => setShowEditProposal(false)}
                                className="text-xs font-bold text-slate-500 hover:text-slate-700"
                              >
                                ยกเลิกแก้ไข
                              </button>
                            )}
                          </div>

                          <p className="text-slate-600">
                            เนื่องจากอาจารย์ผู้เชี่ยวชาญได้ตอบรับคำเชิญแล้ว ท่านสามารถระบุวันเวลาและสถานที่ที่ได้ประสานงานไว้ เพื่อให้อาจารย์ประจำวิชาเคาะตารางสอบเป็นทางการ
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                วันและเวลาที่เสนอเข้าสอบ *
                              </label>
                              <input
                                type="datetime-local"
                                value={proposedDate}
                                onChange={(e) => setProposedDate(e.target.value)}
                                required
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                สถานที่ / ห้องสอบ / ลิงก์ออนไลน์ *
                              </label>
                              <input
                                type="text"
                                value={proposedRoom}
                                onChange={(e) => setProposedRoom(e.target.value)}
                                required
                                placeholder="เช่น ห้องปฏิบัติการคอมพิวเตอร์ 1"
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                แนบไฟล์สไลด์นำเสนอ (.pdf / .docx / .pptx)
                              </label>
                              <input
                                type="file"
                                name="file"
                                accept=".pdf,.docx,.pptx"
                                className="w-full p-2 rounded-xl border border-slate-200 bg-white text-[11px]"
                              />
                            </div>

                            <div className="md:col-span-3">
                              <label className="block font-bold text-slate-700 mb-1">
                                รายละเอียดและบันทึกการประสานงาน (Notes)
                              </label>
                              <textarea
                                value={proposedDetails}
                                onChange={(e) => setProposedDetails(e.target.value)}
                                rows={2}
                                placeholder="เช่น ได้ประสานงานกับ อ.ที่ปรึกษา และ อ.ผู้เชี่ยวชาญ เรียบร้อยแล้ว ทั้งสองท่านสะดวกช่วงเวลานี้ครับ"
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="submit"
                              disabled={isPending}
                              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5"
                            >
                              <CalendarCheck className="w-3.5 h-3.5" />
                              <span>
                                {isPending
                                  ? "กำลังส่งคำขอ..."
                                  : "ยื่นคำร้องขอนัดสอบถึงอาจารย์ประจำวิชา"}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          SECTION C: INSTRUCTOR / ADMIN VIEW (อาจารย์ประจำวิชา & ผู้ดูแลระบบ)
         ========================================================================= */}
      {(user.role === "INSTRUCTOR" || isAdmin) && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-black text-slate-800">
                  อนุมัติ ทค.1 และจัดการตารางสอบหัวข้อ ({eligibleGroups.length} กลุ่ม)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ตรวจอนุมัติแบบเสนอหัวข้อ ทค.1 (ด่าน 2/3) • นัดหมายเวลาสอบและกำหนดผู้เชี่ยวชาญ • บันทึกผลการสอบ 4 สถานะ
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-bold">
                {(
                  [
                    { key: "ALL", label: "ทั้งหมด", activeCls: "bg-white text-slate-800 shadow-2xs" },
                    {
                      key: "TK1_PENDING",
                      label: "รอตรวจ ทค.1",
                      activeCls: "bg-white text-amber-800 shadow-2xs",
                    },
                    {
                      key: "DEFENSE_QUEUE",
                      label: "พร้อม/รอจัดสอบ",
                      activeCls: "bg-white text-indigo-700 shadow-2xs",
                    },
                    {
                      key: "SCHEDULED",
                      label: "มีตารางแล้ว",
                      activeCls: "bg-white text-blue-700 shadow-2xs",
                    },
                    {
                      key: "PASSED",
                      label: "ผ่านแล้ว",
                      activeCls: "bg-white text-emerald-700 shadow-2xs",
                    },
                    {
                      key: "REVISION",
                      label: "สอบแก้ตัว/ขาดสอบ",
                      activeCls: "bg-white text-rose-700 shadow-2xs",
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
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

            {/* Groups List */}
            <div className="space-y-4">
              {filteredGroups.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  ไม่มีกลุ่มโครงงานในหมวดหมู่นี้
                </div>
              ) : (
                filteredGroups.map((g) => {
                  const def = g.topicDefense;
                  const tk1 = def?.tk1Status || "NOT_SUBMITTED";
                  const isGroupTk1Approved = tk1 === "APPROVED";
                  const isPassed = def?.status === "PASSED";
                  const isCond = def?.status === "CONDITIONAL_PASSED";
                  const isRev = def?.status === "REVISION_REQUIRED";
                  const isGroupMissed = def?.status === "MISSED";
                  const isSched = def?.status === "SCHEDULED";
                  const isReq = def?.status === "INSTRUCTOR_REQUESTED";

                  const canApproveBoth =
                    (isDeptHead && g.track?.instructorId === user.id) || isAdmin;
                  const showTk1ReviewPanel =
                    tk1 === "PENDING_INSTRUCTOR" || expandedTk1GroupId === g.id;
                  const groupExperts = teachers.filter((t) => t.id !== g.advisorId);

                  return (
                    <div
                      key={g.id}
                      className="p-4 sm:p-5 rounded-2xl border border-slate-200/90 bg-white hover:border-slate-300 transition space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono">
                              {g.projectCode || "NO-CODE"}
                            </span>
                            {g.track && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                {getProgramLevelLabel(g.track.level)} • {g.track.majorName} ({g.track.totalWeeks} สัปดาห์)
                              </span>
                            )}
                            {g.track?.defenseSchedulingMode && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                {g.track.defenseSchedulingMode === "INSTRUCTOR_FIRST"
                                  ? "ประจำวิชากำหนดตาราง"
                                  : "นักศึกษานัดสอบเอง"}
                              </span>
                            )}
                            {(def?.attemptNumber || 1) > 1 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                รอบที่ {def.attemptNumber}
                              </span>
                            )}

                            {/* Status Pill */}
                            {!isGroupTk1Approved ? (
                              <span
                                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                  tk1 === "PENDING_INSTRUCTOR"
                                    ? "bg-amber-100 text-amber-900"
                                    : tk1 === "PENDING_DEPT_HEAD"
                                    ? "bg-violet-100 text-violet-900"
                                    : tk1 === "CHANGES_REQUESTED_INSTRUCTOR" ||
                                      tk1 === "CHANGES_REQUESTED_DEPT_HEAD"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {tk1 === "PENDING_INSTRUCTOR"
                                  ? "ทค.1: รอประจำวิชาพิจารณา (2/3)"
                                  : tk1 === "PENDING_DEPT_HEAD"
                                  ? "ทค.1: รอหัวหน้าแผนกอนุมัติ (3/3)"
                                  : tk1 === "CHANGES_REQUESTED_INSTRUCTOR"
                                  ? "ทค.1: ส่งกลับแก้ไข (ประจำวิชา)"
                                  : tk1 === "CHANGES_REQUESTED_DEPT_HEAD"
                                  ? "ทค.1: ส่งกลับแก้ไข (หัวหน้าแผนก)"
                                  : "ทค.1: รอนักศึกษายื่นคำร้อง"}
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                  isPassed
                                    ? "bg-emerald-100 text-emerald-800"
                                    : isCond
                                    ? "bg-amber-100 text-amber-800"
                                    : isRev || isGroupMissed
                                    ? "bg-rose-100 text-rose-800"
                                    : isSched
                                    ? "bg-blue-100 text-blue-800"
                                    : isReq
                                    ? "bg-indigo-100 text-indigo-800"
                                    : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                }`}
                              >
                                {isPassed
                                  ? "✓ ผ่านสมบูรณ์"
                                  : isCond
                                  ? "⚠️ ผ่านแบบมีเงื่อนไข"
                                  : isGroupMissed
                                  ? "⏳ สอบไม่ทัน / ขาดสอบ"
                                  : isRev
                                  ? "🔄 สอบแก้ตัว"
                                  : isSched
                                  ? "📅 มีตารางสอบแล้ว"
                                  : isReq
                                  ? "⚡ ยื่นขอสอบแล้ว"
                                  : "ทค.1 ครบ 3/3 • พร้อมนัดสอบ"}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1.5">{g.titleTh}</h4>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/projects/${g.id}`}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700"
                          >
                            รายละเอียดกลุ่ม
                          </Link>

                          {!isGroupTk1Approved ? (
                            tk1 === "PENDING_DEPT_HEAD" && (isDeptHead || isAdmin) ? (
                              <Link
                                href="/dept-head/approvals"
                                className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>ไปคิวหัวหน้าแผนก →</span>
                              </Link>
                            ) : tk1 !== "PENDING_INSTRUCTOR" && tk1 !== "NOT_SUBMITTED" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTk1GroupId(expandedTk1GroupId === g.id ? null : g.id)
                                }
                                className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold"
                              >
                                ตรวจ ทค.1 ซ้ำ
                              </button>
                            ) : null
                          ) : (
                            <>
                              {/* Schedule / Adjust button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSchedulingGroupId(g.id);
                                  setSchedulingDate(
                                    toLocalDateTimeInputValue(
                                      def?.scheduledDate || def?.proposedDate
                                    )
                                  );
                                  setSchedulingRoom(def?.room || "ห้องสอบโครงงาน");
                                  setSchedulingNote(def?.examNote || "");
                                  setSchedulingExpertId(def?.expertId || "");
                                }}
                                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1 shadow-2xs"
                              >
                                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                                <span>{isSched ? "ปรับเปลี่ยนเวลา" : "กำหนดวันสอบ"}</span>
                              </button>

                              {/* Record Grade button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setGradingGroupId(g.id);
                                  setGradingStatus(
                                    isPassed
                                      ? "PASSED"
                                      : isCond
                                      ? "CONDITIONAL_PASSED"
                                      : isGroupMissed
                                      ? "MISSED"
                                      : isRev
                                      ? "REVISION_REQUIRED"
                                      : "PASSED"
                                  );
                                  setGradingExamNote(def?.examNote || "");
                                  setGradingConditionNote(def?.conditionNote || "");
                                }}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>บันทึกผลสอบ</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Detail row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 text-xs text-slate-600">
                        <div>
                          <strong className="text-slate-700">ที่ปรึกษา (1/3):</strong>{" "}
                          {g.advisor?.name || "-"}
                        </div>
                        <div>
                          <strong className="text-slate-700">ผู้เชี่ยวชาญ:</strong>{" "}
                          {def?.expert?.name ? (
                            <span className="text-purple-800 font-semibold">
                              {def.expert.name} ({def.expertStatus})
                            </span>
                          ) : (
                            <span className="text-slate-400">ยังไม่ระบุ</span>
                          )}
                        </div>
                        <div>
                          <strong className="text-slate-700">กำหนดการสอบ:</strong>{" "}
                          {def?.scheduledDate ? (
                            <span className="text-emerald-700 font-bold">
                              {new Date(def.scheduledDate).toLocaleString("th-TH")}
                            </span>
                          ) : def?.proposedDate ? (
                            <span className="text-indigo-600">
                              ขอสอบ: {new Date(def.proposedDate).toLocaleString("th-TH")}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </div>
                      </div>

                      {/* Members + Uploaded Files Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            สมาชิก:{" "}
                            {g.members
                              ?.map((m: any) => m.user?.name)
                              .filter(Boolean)
                              .join(", ") || "-"}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          {def?.tk1FileUrl && (
                            <a
                              href={def.tk1FileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-indigo-700 hover:underline flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>เปิดดูไฟล์ ทค.1 ({def.tk1FileName || "ไฟล์แนบ"})</span>
                            </a>
                          )}
                          {def?.presentationUrl && (
                            <a
                              href={def.presentationUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-purple-700 hover:underline flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>เปิดดูสไลด์ขอสอบ</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Inline TK1 Review Panel */}
                      {showTk1ReviewPanel && (
                        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-black text-amber-950 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-amber-700" />
                              พิจารณาอนุมัติแบบเสนอหัวข้อ ทค.1 (ด่าน 2/3 อาจารย์ประจำวิชา)
                            </span>
                            {def?.tk1Note && (
                              <span className="text-[11px] text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-amber-200">
                                คำชี้แจง: {def.tk1Note}
                              </span>
                            )}
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              ความเห็นอาจารย์ประจำวิชา (บังคับกรอกกรณีส่งกลับแก้ไข):
                            </label>
                            <input
                              type="text"
                              value={tk1Comments[g.id] || ""}
                              onChange={(e) =>
                                setTk1Comments((prev) => ({ ...prev, [g.id]: e.target.value }))
                              }
                              placeholder="เช่น อนุมัติหัวข้อตามเสนอ / หรือระบุสิ่งที่ต้องปรับปรุง..."
                              className="w-full p-2.5 rounded-xl border border-amber-200 bg-white"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleInstructorTk1Decision(g.id, "REQUEST_CHANGES")}
                              className="px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold"
                            >
                              ส่งกลับแก้ไข (ทค.1)
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleInstructorTk1Decision(g.id, "APPROVE")}
                              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-2xs"
                            >
                              อนุมัติ (ประจำวิชา ➔ ส่งต่อหัวหน้าแผนก)
                            </button>
                            {canApproveBoth && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleInstructorTk1Decision(g.id, "APPROVE_BOTH")}
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-violet-600 hover:opacity-95 text-white font-bold shadow-xs flex items-center gap-1.5"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>อนุมัติประจำวิชา + ลงนามหัวหน้าแผนกพร้อมกัน</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* If conditional passed and has revised file */}
                      {isCond && def?.conditionFile && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                          <span className="text-amber-900 font-medium">
                            📄 นักศึกษาส่งไฟล์ ทค.1 ฉบับปรับปรุงตามเงื่อนไขแล้ว
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={def.conditionFile}
                              target="_blank"
                              rel="noreferrer"
                              className="font-bold text-amber-800 underline hover:text-amber-950"
                            >
                              เปิดดูไฟล์
                            </a>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleAdvisorClearCondition(g.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                            >
                              อนุมัติผ่านสมบูรณ์
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Scheduling Inline Modal */}
                      {schedulingGroupId === g.id && (
                        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3 mt-3 text-xs">
                          <div className="flex items-center justify-between">
                            <h5 className="font-bold text-indigo-950">
                              กำหนด / ปรับเปลี่ยนวันเวลาสอบ: {g.projectCode}
                            </h5>
                            <button
                              type="button"
                              onClick={() => setSchedulingGroupId(null)}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                วันและเวลาสอบ *
                              </label>
                              <input
                                type="datetime-local"
                                value={schedulingDate}
                                onChange={(e) => setSchedulingDate(e.target.value)}
                                required
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                ห้องสอบ / สถานที่ *
                              </label>
                              <input
                                type="text"
                                value={schedulingRoom}
                                onChange={(e) => setSchedulingRoom(e.target.value)}
                                placeholder="เช่น ห้องบรรยาย 401 อาคารเทคโนโลยี"
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                อาจารย์ผู้เชี่ยวชาญ (เลือก/มอบหมายเพิ่มเติมได้)
                              </label>
                              <select
                                value={schedulingExpertId}
                                onChange={(e) => setSchedulingExpertId(e.target.value)}
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              >
                                <option value="">-- คงตามกลุ่ม / ยังไม่ระบุผู้เชี่ยวชาญ --</option>
                                {groupExperts.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} {t.expertise ? `(${t.expertise})` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                หมายเหตุ / คำชี้แจงถึงนักศึกษา
                              </label>
                              <input
                                type="text"
                                value={schedulingNote}
                                onChange={(e) => setSchedulingNote(e.target.value)}
                                placeholder="เช่น แต่งกายชุดนักศึกษาถูกระเบียบ นำสไลด์มาด้วย"
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setSchedulingGroupId(null)}
                              className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleInstructorSchedule(g.id)}
                              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                            >
                              {isPending ? "กำลังบันทึก..." : "ยืนยันตารางสอบ"}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Grading Inline Modal */}
                      {gradingGroupId === g.id && (
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-300 space-y-3 mt-3 text-xs">
                          <div className="flex items-center justify-between">
                            <h5 className="font-bold text-slate-900">
                              บันทึกผลการสอบนำเสนอหัวข้อ: {g.projectCode}
                            </h5>
                            <button
                              type="button"
                              onClick={() => setGradingGroupId(null)}
                              className="text-slate-400 hover:text-slate-600"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="space-y-3">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                ผลการตัดสินของคณะกรรมการ *
                              </label>
                              <select
                                value={gradingStatus}
                                onChange={(e: any) => setGradingStatus(e.target.value)}
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                              >
                                <option value="PASSED">🟢 ผ่านการสอบสมบูรณ์ (Passed)</option>
                                <option value="CONDITIONAL_PASSED">
                                  🟡 ผ่านแบบมีเงื่อนไข (Passed with Conditions)
                                </option>
                                <option value="REVISION_REQUIRED">
                                  🔴 ไม่ผ่าน / ให้สอบแก้ตัว (Revision Required)
                                </option>
                                <option value="MISSED">
                                  ⏳ สอบไม่ทัน / ขาดสอบ (เปิดให้นัดสอบรอบใหม่เอง)
                                </option>
                              </select>
                            </div>

                            {gradingStatus === "CONDITIONAL_PASSED" && (
                              <div>
                                <label className="block font-bold text-amber-900 mb-1">
                                  ระบุเงื่อนไข/จุดที่นักศึกษาต้องแก้ไขให้เรียบร้อย *
                                </label>
                                <textarea
                                  rows={2}
                                  value={gradingConditionNote}
                                  onChange={(e) => setGradingConditionNote(e.target.value)}
                                  placeholder="เช่น ปรับปรุงขอบเขตข้อ 3.2 และตารางงบประมาณ ส่งให้อาจารย์ที่ปรึกษาตรวจรับรอง"
                                  className="w-full p-2.5 rounded-xl border border-amber-300 bg-amber-50/50"
                                />
                              </div>
                            )}

                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                ข้อเสนอแนะ / บันทึกผลการสอบภาพรวม
                              </label>
                              <textarea
                                rows={2}
                                value={gradingExamNote}
                                onChange={(e) => setGradingExamNote(e.target.value)}
                                placeholder="ข้อเสนอแนะเพิ่มเติมจากคณะกรรมการ..."
                                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setGradingGroupId(null)}
                              className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold"
                            >
                              ยกเลิก
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleRecordGrading(g.id)}
                              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                            >
                              {isPending ? "กำลังบันทึก..." : "บันทึกผลการสอบ"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
