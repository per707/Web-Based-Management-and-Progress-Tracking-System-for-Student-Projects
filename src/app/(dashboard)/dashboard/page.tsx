import { getCurrentUser } from "@/lib/auth";
import { getActiveTermWithTracks, resolveTrackForStudent } from "@/lib/academic";
import { getProgramLevelLabel } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { isLocalStorageDriver } from "@/lib/supabase";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Users,
  Lock,
  ArrowRight,
  ShieldCheck,
  FileText,
  Layers,
  Sparkles,
  Check,
  AlertTriangle,
  Activity,
  Calendar,
  MessageSquare,
  Database,
  HardDrive,
  Server,
  UserCheck,
  GraduationCap,
  Upload,
} from "lucide-react";
import { getStatusBadge } from "@/lib/workflow";
import { computeTk2WeekTiming, getTopicDefensePassedAt } from "@/lib/tk2Deadline";
import { ExpandableText } from "@/components/ExpandableText";
import { EnrollNewTermBox } from "@/components/EnrollNewTermBox";

function formatSubmissionActionUrl(sub: { task?: { code?: string } | null } | null) {
  if (!sub?.task?.code) return "/tk2";
  if (sub.task.code.startsWith("CH")) {
    return `/chapters/${sub.task.code}`;
  }
  if (sub.task.code.startsWith("APP_")) {
    return `/appendix/${sub.task.code}`;
  }
  return "/tk2";
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Cache start of today for scheduled defense queries
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // ==========================================
  // 1. STUDENT DASHBOARD (5-Second Action-First Cockpit)
  // ==========================================
  if (user.role === "STUDENT") {
    const membership = user.groupMemberships[0];
    const group = membership?.group;

    if (!group) {
      const pendingInvitations = await prisma.groupMember.findMany({
        where: { userId: user.id, status: "PENDING", group: { isLocked: false } },
        include: {
          group: {
            include: {
              advisor: { select: { name: true } },
              track: true,
              members: {
                where: { roleInGroup: "LEADER" },
                include: { user: { select: { name: true } } },
              },
            },
          },
        },
        orderBy: { joinedAt: "desc" },
      });

      return (
        <div className="bg-surface rounded-3xl border border-hairline p-6 sm:p-10 text-center max-w-xl mx-auto my-8 sm:my-12 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-status-warning-bg text-status-warning-fg flex items-center justify-center mx-auto">
            <Users className="w-8 h-8" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-ink">คุณยังไม่มีกลุ่มโครงงาน</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              เริ่มต้นโดยการสร้างกลุ่มโครงงานใหม่ ทำเดี่ยว หรือตอบรับคำเชิญเข้าร่วมกลุ่มจากเพื่อนร่วมระดับชั้นเดียวกัน
            </p>
          </div>

          {pendingInvitations.length > 0 && (
            <div className="p-4 rounded-2xl bg-status-warning-bg/70 text-left space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-status-warning-fg">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>คุณมีคำเชิญเข้าร่วมกลุ่มโครงงานรอการตอบรับ ({pendingInvitations.length} รายการ)</span>
              </div>
              <div className="space-y-2">
                {pendingInvitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3 rounded-2xl bg-surface text-xs flex items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-ink block truncate">
                        {inv.group.titleTh}
                      </span>
                      <span className="text-[11px] text-ink-muted">
                        หัวหน้ากลุ่ม: {inv.group.members[0]?.user?.name || "-"}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-warning-bg text-status-warning-fg shrink-0">
                      รอกดตอบรับ
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!user.enrolledTrackId || !user.enrolledTrack?.term?.isActive) && (
            <EnrollNewTermBox
              currentTrackLabel={
                user.enrolledTrack
                  ? `${getProgramLevelLabel(user.enrolledTrack.level)} ${user.enrolledTrack.majorName} (${user.enrolledTrack.term.semester}/${user.enrolledTrack.term.academicYear})`
                  : null
              }
            />
          )}

          <Link
            href="/group"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-full font-semibold text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.99] transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <span>
              {pendingInvitations.length > 0
                ? "ไปที่หน้าจัดการกลุ่มเพื่อกดตอบรับคำเชิญ"
                : "ไปที่หน้าจัดการกลุ่มและเลือกที่ปรึกษา"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      );
    }

    // 1. Determine Track config (ปวช. 18 สัปดาห์ vs ปวส. 15 สัปดาห์) & current academic week
    const groupTrack = group.track;
    const resolvedStudentTrack = !groupTrack
      ? await resolveTrackForStudent({
          programLevel: user.programLevel,
          majorCode: user.majorCode,
        })
      : null;
    const matchedTrack = groupTrack || resolvedStudentTrack?.track;
    const displayTerm = groupTrack?.term || resolvedStudentTrack?.term;

    const semesterConfig = {
      semester: displayTerm?.semester || 1,
      academicYear: displayTerm?.academicYear || "2569",
      startDate: matchedTrack?.startDate || new Date(),
      totalWeeks: matchedTrack?.totalWeeks || (user.programLevel === "PVS" ? 15 : 18),
    };

    let currentWeek = 1;
    if (semesterConfig?.startDate) {
      const diff = Math.ceil(
        (Date.now() - new Date(semesterConfig.startDate).getTime()) / (7 * 24 * 60 * 60 * 1000)
      );
      if (diff < 1) {
        currentWeek = 1;
      } else if (diff > (semesterConfig.totalWeeks || 18)) {
        currentWeek = semesterConfig.totalWeeks || 18;
      } else {
        currentWeek = diff;
      }
    }

    // 2. Parallel queries for all student data
    const [
      chapters,
      allTk2Submissions,
      revisionSubmission,
      inReviewSubmission,
      feedbacksCount,
      latestFeedback,
      trackSchedules,
      appendixTasks,
      courseAssignments,
    ] = await Promise.all([
      prisma.deliverableTask.findMany({
        where: { category: { code: "CHAPTERS" } },
        orderBy: { sequence: "asc" },
        include: {
          submissions: {
            where: { groupId: group.id },
            include: { submittedBy: { select: { id: true, name: true } } },
          },
        },
      }),
      prisma.submission.findMany({
        where: {
          groupId: group.id,
          task: { code: "TK2" },
        },
        include: { task: true },
        orderBy: { weekNumber: "asc" },
      }),
      prisma.submission.findFirst({
        where: {
          groupId: group.id,
          status: {
            in: [
              "CHANGES_REQUESTED_TIER1",
              "CHANGES_REQUESTED_TIER2",
            ],
          },
        },
        include: { task: true },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.submission.findFirst({
        where: {
          groupId: group.id,
          status: {
            in: ["SUBMITTED_TIER1", "SUBMITTED_TIER2"],
          },
        },
        include: { task: true },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.feedback.count({
        where: {
          submission: { groupId: group.id },
        },
      }),
      prisma.feedback.findFirst({
        where: {
          submission: { groupId: group.id },
        },
        include: {
          reviewer: { select: { name: true, role: true, email: true } },
          submission: { select: { status: true, task: { select: { title: true, code: true } }, weekNumber: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      matchedTrack?.id
        ? prisma.weeklyTk2Schedule.findMany({
            where: { trackId: matchedTrack.id },
            orderBy: { weekNumber: "asc" },
          })
        : Promise.resolve([]),
      prisma.deliverableTask.findMany({
        where: { category: { code: "APPENDIX" } },
        orderBy: { sequence: "asc" },
        include: {
          submissions: {
            where: { groupId: group.id, weekNumber: 0 },
            select: { status: true, submittedAt: true },
          },
        },
      }),
      group.topicDefense?.status === "PASSED" && matchedTrack?.id
        ? prisma.courseAssignment.findMany({
            where: { trackId: matchedTrack.id },
            include: {
              slots: { select: { id: true } },
              submissions: {
                where: { groupId: group.id },
                select: {
                  id: true,
                  status: true,
                  submittedAt: true,
                  reviewedAt: true,
                  reviewComment: true,
                  reviewedBy: { select: { name: true } },
                },
              },
            },
            orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          })
        : Promise.resolve([]),
    ]);

    const totalWeeks = semesterConfig?.totalWeeks || 18;
    const tk2ApprovedCount = allTk2Submissions.filter((s) => s.status === "APPROVED").length;
    const tk2PendingCount = allTk2Submissions.filter((s) =>
      ["SUBMITTED_TIER1", "SUBMITTED_TIER2"].includes(s.status)
    ).length;
    const tk2CurrentWeekSub = allTk2Submissions.find((s) => s.weekNumber === currentWeek);
    const overdueTk2InReview =
      allTk2Submissions
        .filter(
          (s) =>
            s.weekNumber < currentWeek &&
            ["SUBMITTED_TIER1", "SUBMITTED_TIER2"].includes(s.status)
        )
        .pop() || null;

    const activeInReview = inReviewSubmission || overdueTk2InReview;

    const defense = group.topicDefense;
    const tk1Status = defense?.tk1Status || "NOT_SUBMITTED";
    const isTk1Approved = tk1Status === "APPROVED";
    const isTk1PendingInstructor = tk1Status === "PENDING_INSTRUCTOR";
    const isTk1InstructorApproved = tk1Status === "INSTRUCTOR_APPROVED";
    const isTk1PendingDeptHead = tk1Status === "PENDING_DEPT_HEAD";
    const isTk1PassedInstructor =
      isTk1InstructorApproved || isTk1PendingDeptHead || isTk1Approved;
    const isTk1ChangesRequested =
      tk1Status === "CHANGES_REQUESTED_INSTRUCTOR" ||
      tk1Status === "CHANGES_REQUESTED_DEPT_HEAD";

    const hasAdvisorLocked = Boolean(group.isLocked && group.advisorId);
    const isPendingAdvisor = group.status === "PENDING_ADVISOR" || Boolean(group.advisorId && !group.isLocked);
    const isDefensePassed = defense?.status === "PASSED";
    const isConditionalPassed = defense?.status === "CONDITIONAL_PASSED";
    const isDefenseRevision = defense?.status === "REVISION_REQUIRED";
    const isDefenseMissed = defense?.status === "MISSED";
    const isDefenseInProgress = defense?.status === "IN_PROGRESS";
    const isDefenseScheduled = defense?.status === "SCHEDULED";
    const isInstructorRequested = defense?.status === "INSTRUCTOR_REQUESTED";
    const isExpertAccepted = defense?.expertStatus === "ACCEPTED";
    const isExpertPending = defense?.expertStatus === "PENDING";

    const approvedChaptersCount = chapters.filter(
      (c) => c.submissions[0]?.status === "APPROVED"
    ).length;

    // Academic deadline calculations synced with /tk2 (Topic Defense baseline week)
    const nowMs = Date.now();
    const defensePassedAt = getTopicDefensePassedAt(defense);
    const currentWeekSchedule = trackSchedules.find((s) => s.weekNumber === currentWeek);
    const semStartDate = semesterConfig?.startDate ? new Date(semesterConfig.startDate) : new Date();
    const currentWeekStart = currentWeekSchedule?.startDate
      ? new Date(currentWeekSchedule.startDate)
      : new Date(semStartDate.getTime() + (currentWeek - 1) * 7 * 24 * 60 * 60 * 1000);
    const fallbackWeekDue = currentWeekSchedule?.endDate
      ? new Date(currentWeekSchedule.endDate)
      : new Date(currentWeekStart.getTime() + 6 * 24 * 60 * 60 * 1000);

    const currentWeekTiming =
      trackSchedules.length > 0
        ? computeTk2WeekTiming({
            weekNumber: currentWeek,
            schedules: trackSchedules,
            passedAt: defensePassedAt,
            submission: tk2CurrentWeekSub,
            nowMs,
          })
        : null;

    const currentWeekDue = currentWeekTiming?.effectiveDeadlineMs
      ? new Date(currentWeekTiming.effectiveDeadlineMs)
      : fallbackWeekDue;
    const overdueTk2Count = trackSchedules.filter((s) => {
      const sub = allTk2Submissions.find((item) => item.weekNumber === s.weekNumber);
      return computeTk2WeekTiming({
        weekNumber: s.weekNumber,
        schedules: trackSchedules,
        passedAt: defensePassedAt,
        submission: sub,
        nowMs,
      }).showOverdueNotSubmitted;
    }).length;

    const diffTime = currentWeekDue.getTime() - nowMs;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const currentWeekDueFormatted = currentWeekDue.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "2-digit",
    });
    const daysRemainingText = currentWeekTiming?.showOverdueNotSubmitted
      ? `ส่งล่าช้า (${currentWeekTiming.lateDays} วัน)`
      : diffDays > 0
      ? `เหลืออีก ${diffDays} วัน`
      : diffDays === 0
      ? "ครบกำหนดวันนี้"
      : "เลยกำหนดส่ง";

    // Assignments & Appendix summaries
    const assignmentPriority = (status?: string) => {
      if (status === "CHANGES_REQUESTED") return 0;
      if (!status) return 1;
      if (status === "SUBMITTED") return 2;
      return 3;
    };
    const sortedAssignments = [...courseAssignments].sort(
      (a, b) =>
        assignmentPriority(a.submissions[0]?.status) -
        assignmentPriority(b.submissions[0]?.status)
    );
    const assignmentsApprovedCount = courseAssignments.filter(
      (a) => a.submissions[0]?.status === "APPROVED"
    ).length;
    const revisionAssignment = sortedAssignments.find(
      (a) => a.submissions[0]?.status === "CHANGES_REQUESTED"
    );
    const unsubmittedAssignment = sortedAssignments.find((a) => !a.submissions[0]);
    const incompleteAppendix = appendixTasks.find(
      (t) => t.submissions[0]?.status !== "APPROVED"
    );

    // Calculate overall progress & completed milestones (out of 5 major milestones)
    // Milestone 1: Group & Advisor (15%)
    // Milestone 2: TK1 3-Approver Gate + Topic Defense Passed (25% -> cumulative 40%)
    // Milestones 3 & 4: Chapters 1-5 (40%)
    // Milestone 5: Weekly TK2 Progress (20%)
    let overallScore = 0;
    let completedMajorSteps = 0;
    if (hasAdvisorLocked) {
      overallScore += 15;
      completedMajorSteps++;
    } else if (isPendingAdvisor) {
      overallScore += 8;
    }

    if (isDefensePassed) {
      overallScore += 25;
      completedMajorSteps++;
    } else if (isConditionalPassed) {
      overallScore += 22;
    } else if (isDefenseInProgress) {
      overallScore += 20;
    } else if (isDefenseScheduled) {
      overallScore += 18;
    } else if (isInstructorRequested || isExpertAccepted) {
      overallScore += 15;
    } else if (isTk1Approved) {
      overallScore += 12;
    } else if (isTk1PendingDeptHead) {
      overallScore += 8;
    } else if (isTk1PendingInstructor || isTk1ChangesRequested) {
      overallScore += 4;
    }

    overallScore += Math.round((approvedChaptersCount / 5) * 40);
    if (approvedChaptersCount >= 3) completedMajorSteps++;
    if (approvedChaptersCount >= 5) completedMajorSteps++;

    overallScore += Math.round((Math.min(totalWeeks, tk2ApprovedCount) / totalWeeks) * 20);
    if (tk2ApprovedCount >= Math.floor(totalWeeks / 2)) completedMajorSteps++;

    const overallProgressPercent = Math.min(100, overallScore);

    // Active review pill on Dark Navy Banner
    let bannerReviewStatus = "";
    if (activeInReview) {
      const tierText =
        activeInReview.status === "SUBMITTED_TIER1" ? "รอที่ปรึกษา" : "รอประจำวิชา";
      const docLabel =
        activeInReview.task?.code === "TK2"
          ? `ทค.2 (${tierText})`
          : activeInReview.task?.code?.startsWith("CH")
          ? `บทที่ ${activeInReview.task?.code?.replace("CH", "") || "1"} (${tierText})`
          : `${activeInReview.task?.title || "เอกสาร"} (${tierText})`;
      bannerReviewStatus = ` • อยู่ระหว่างพิจารณา ${docLabel}`;
    }

    const quickActionUrl = !hasAdvisorLocked
      ? "/group"
      : !isDefensePassed
      ? "/defense"
      : revisionSubmission
      ? formatSubmissionActionUrl(revisionSubmission)
      : revisionAssignment
      ? `/assignments/${revisionAssignment.id}`
      : activeInReview
      ? formatSubmissionActionUrl(activeInReview)
      : !tk2CurrentWeekSub
      ? "/tk2"
      : unsubmittedAssignment
      ? `/assignments/${unsubmittedAssignment.id}`
      : approvedChaptersCount < 5
      ? `/chapters/${chapters[approvedChaptersCount]?.code || "CH1"}`
      : incompleteAppendix
      ? `/appendix/${incompleteAppendix.code}`
      : "/tk-forms";

    const quickActionLabel = !hasAdvisorLocked
      ? isPendingAdvisor
        ? "ติดตามคำขออาจารย์ที่ปรึกษา"
        : "เลือกอาจารย์ที่ปรึกษา"
      : !isDefensePassed
      ? isConditionalPassed
        ? "ส่งไฟล์แก้ไขตามเงื่อนไข ทค.1"
        : isDefenseRevision || isDefenseMissed
        ? "นัดสอบหัวข้อรอบใหม่"
        : isDefenseInProgress
        ? "เข้าหน้าห้องสอบหัวข้อ"
        : isDefenseScheduled
        ? "ดูตารางนัดสอบหัวข้อ"
        : isInstructorRequested
        ? "ติดตามการเคาะตารางสอบ"
        : isExpertAccepted
        ? "ยื่นเสนอวันนัดสอบหัวข้อ"
        : isExpertPending
        ? "ติดตามการตอบรับผู้เชี่ยวชาญ"
        : isTk1Approved
        ? "เชิญผู้เชี่ยวชาญร่วมสอบหัวข้อ"
        : isTk1ChangesRequested
        ? "แก้ไขและยื่นแบบ ทค.1 ใหม่"
        : isTk1PendingInstructor || isTk1PendingDeptHead
        ? "ติดตามผลอนุมัติ ทค.1"
        : "ยื่นแบบ ทค.1 เสนอหัวข้อ"
      : revisionSubmission
      ? "อัปโหลดเอกสารฉบับแก้ไข"
      : revisionAssignment
      ? "แก้ไขงานสอบย่อยที่ส่งกลับ"
      : !tk2CurrentWeekSub
      ? `ส่งรายงาน ทค.2 (สัปดาห์ที่ ${currentWeek})`
      : unsubmittedAssignment
      ? "ส่งงานสอบย่อยที่ได้รับมอบหมาย"
      : approvedChaptersCount < 5
      ? `ส่งรายงาน บทที่ ${approvedChaptersCount + 1}`
      : incompleteAppendix
      ? "ส่งส่วนประกอบเล่มที่เหลือ"
      : "ดูแบบฟอร์ม ทค. ทั้งหมด";

    const membersText =
      group.members?.map((m: any) => m.user?.name || "").filter(Boolean).join(", ") ||
      `${group.members?.length ?? 0} คน`;

    // Active chapter info
    const activeChIndex = approvedChaptersCount; // 0 for CH1, 1 for CH2, etc.

    // Chapter rows for Phase B (Post-Topic-Defense)
    type ChapterRowItem = {
      id: string;
      code: string;
      sequence: number;
      title: string;
      statusBadge: { label: string; colorClass: string };
      dateLabel?: string;
      actionUrl?: string;
      actionLabel?: string;
      isPrimaryAction?: boolean;
      isApproved: boolean;
      isLocked: boolean;
    };

    const chapterRows: ChapterRowItem[] = chapters.map((ch, idx) => {
      const sub = ch.submissions[0];
      const status = sub?.status || "DRAFT";
      const isApproved = status === "APPROVED";
      const isLocked =
        !isApproved &&
        (!isDefensePassed ||
          (idx > 0 && chapters[idx - 1]?.submissions[0]?.status !== "APPROVED"));

      let badge: { label: string; colorClass: string } = getStatusBadge(
        isLocked ? "LOCKED" : status
      );
      if (isLocked) {
        badge = {
          label: `รอบทที่ ${idx} ผ่านก่อน`,
          colorClass: "bg-status-neutral-bg text-status-neutral-fg",
        };
      } else if (status === "SUBMITTED_TIER1") {
        badge = {
          label: "รอที่ปรึกษาตรวจ",
          colorClass: "bg-status-warning-bg text-status-warning-fg",
        };
      } else if (status === "SUBMITTED_TIER2") {
        badge = {
          label: "รอประจำวิชาอนุมัติ",
          colorClass: "bg-status-info-bg text-status-info-fg",
        };
      } else if (status === "CHANGES_REQUESTED_TIER1" || status === "CHANGES_REQUESTED_TIER2") {
        badge = {
          label:
            status === "CHANGES_REQUESTED_TIER2"
              ? "ประจำวิชาแจ้งแก้ไข"
              : "ที่ปรึกษาแจ้งแก้ไข",
          colorClass: "bg-status-danger-bg text-status-danger-fg",
        };
      }

      const cleanChTitle = ch.title?.includes(":")
        ? ch.title.split(":")[1]?.trim() || ch.title
        : ch.title;
      const dateText = sub?.submittedAt
        ? `อัปโหลด: ${new Date(sub.submittedAt).toLocaleDateString("th-TH", {
            day: "numeric",
            month: "short",
            year: "2-digit",
          })}`
        : undefined;

      return {
        id: ch.id,
        code: ch.code,
        sequence: ch.sequence,
        title: `บทที่ ${ch.sequence}: ${cleanChTitle}`,
        statusBadge: badge,
        dateLabel: dateText,
        actionUrl: isLocked ? undefined : `/chapters/${ch.code}`,
        actionLabel: isApproved
          ? "ดูประวัติ"
          : status.includes("CHANGES_REQUESTED")
          ? "แก้ไขงาน"
          : isLocked
          ? undefined
          : sub
          ? "ติดตามผล"
          : "อัปโหลด",
        isPrimaryAction:
          !isApproved && !isLocked && (!sub || status.includes("CHANGES_REQUESTED")),
        isApproved,
        isLocked,
      };
    });

    const activeChapterItem =
      chapterRows[Math.min(activeChIndex, Math.max(chapterRows.length - 1, 0))] || null;

    // Latest Feedback or TK1 / Topic Defense review note fallback
    const tk1OrDefenseFeedback =
      isTk1ChangesRequested && (defense?.tk1DeptHeadComment || defense?.tk1InstructorComment)
        ? {
            reviewerName:
              tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                ? "หัวหน้าแผนกวิชา (ตรวจ ทค.1)"
                : `${matchedTrack?.instructor?.name || "อาจารย์ประจำวิชา"} (ตรวจ ทค.1)`,
            comment: defense.tk1DeptHeadComment || defense.tk1InstructorComment || "",
            date: defense?.updatedAt || defense?.tk1SubmittedAt,
            badgeLabel: "ส่งกลับแก้ไข ทค.1",
            badgeClass: "bg-status-danger-bg text-status-danger-fg",
            linkUrl: "/defense",
            linkLabel: "ไปหน้าแก้ไข ทค.1",
          }
        : isConditionalPassed && (defense?.conditionNote || defense?.examNote)
        ? {
            reviewerName: "คณะกรรมการสอบนำเสนอหัวข้อ",
            comment: defense.conditionNote || defense.examNote || "",
            date: defense?.examinedAt || defense?.updatedAt,
            badgeLabel: "เงื่อนไขสอบหัวข้อ",
            badgeClass: "bg-status-warning-bg text-status-warning-fg",
            linkUrl: "/defense",
            linkLabel: "ไปหน้าส่งงานแก้ตามเงื่อนไข",
          }
        : (isDefenseRevision || isDefenseMissed) && defense?.examNote
        ? {
            reviewerName: "คณะกรรมการสอบนำเสนอหัวข้อ",
            comment: defense.examNote,
            date: defense?.examinedAt || defense?.updatedAt,
            badgeLabel: isDefenseMissed ? "ขาดสอบ / นัดใหม่" : "ให้สอบแก้ตัว",
            badgeClass: "bg-status-danger-bg text-status-danger-fg",
            linkUrl: "/defense",
            linkLabel: "ไปหน้านัดสอบหัวข้อใหม่",
          }
        : !latestFeedback &&
          (defense?.examNote || defense?.tk1DeptHeadComment || defense?.tk1InstructorComment)
        ? {
            reviewerName: defense?.examNote
              ? "คณะกรรมการสอบหัวข้อ"
              : defense?.tk1DeptHeadComment
              ? "หัวหน้าแผนกวิชา (ทค.1)"
              : `${matchedTrack?.instructor?.name || "อาจารย์ประจำวิชา"} (ทค.1)`,
            comment:
              defense?.examNote ||
              defense?.tk1DeptHeadComment ||
              defense?.tk1InstructorComment ||
              "",
            date:
              defense?.examinedAt ||
              defense?.tk1DeptHeadApprovedAt ||
              defense?.tk1InstructorApprovedAt,
            badgeLabel: "เห็นชอบ / อนุมัติ",
            badgeClass: "bg-status-success-bg text-status-success-fg",
            linkUrl: "/defense",
            linkLabel: "ดูรายละเอียด ทค.1 / ผลสอบ",
          }
        : null;

    const heroBadge = isDefensePassed
      ? {
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
          label: bannerReviewStatus ? `ผ่านการสอบหัวข้อแล้ว${bannerReviewStatus}` : "ผ่านการสอบหัวข้อแล้ว",
          className: "bg-status-success-bg text-status-success-fg",
        }
      : isConditionalPassed
      ? {
          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
          label: "สอบผ่านแบบมีเงื่อนไข (รอส่งงานแก้)",
          className: "bg-status-warning-bg text-status-warning-fg",
        }
      : isDefenseRevision || isDefenseMissed
      ? {
          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
          label: "ต้องนัดสอบหัวข้อใหม่",
          className: "bg-status-danger-bg text-status-danger-fg",
        }
      : isDefenseInProgress
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "กำลังดำเนินการสอบหัวข้อ",
          className: "bg-status-success-bg text-status-success-fg",
        }
      : isDefenseScheduled
      ? {
          icon: <Calendar className="w-3.5 h-3.5 shrink-0" />,
          label: "มีนัดหมายสอบหัวข้อแล้ว",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isInstructorRequested
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "ยื่นขอสอบแล้ว (รอเคาะตาราง)",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isExpertAccepted
      ? {
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
          label: "ผู้เชี่ยวชาญตอบรับแล้ว (พร้อมขอวันสอบ)",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isExpertPending
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "รอผู้เชี่ยวชาญตอบรับคำเชิญ",
          className: "bg-status-warning-bg text-status-warning-fg",
        }
      : isTk1Approved
      ? {
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
          label: "ทค.1 อนุมัติครบ 3 ท่าน (พร้อมนัดสอบ)",
          className: "bg-status-success-bg text-status-success-fg",
        }
      : isTk1PendingDeptHead
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "ทค.1: รอหัวหน้าแผนกลงนาม (3/3)",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isTk1InstructorApproved
      ? {
          icon: <ArrowRight className="w-3.5 h-3.5 shrink-0" />,
          label: "ทค.1 ผ่าน 2/3 (รอกดส่งหัวหน้าแผนก)",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isTk1PendingInstructor
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "ทค.1: รออาจารย์ประจำวิชาตรวจ (2/3)",
          className: "bg-status-warning-bg text-status-warning-fg",
        }
      : isTk1ChangesRequested
      ? {
          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
          label: "ทค.1 ถูกส่งกลับแก้ไข",
          className: "bg-status-danger-bg text-status-danger-fg",
        }
      : hasAdvisorLocked
      ? {
          icon: <ArrowRight className="w-3.5 h-3.5 shrink-0" />,
          label: "พร้อมส่งแบบ ทค.1 เสนอหัวข้อ",
          className: "bg-status-info-bg text-status-info-fg",
        }
      : isPendingAdvisor
      ? {
          icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
          label: "รออาจารย์ที่ปรึกษากดยอมรับ",
          className: "bg-status-warning-bg text-status-warning-fg",
        }
      : {
          icon: <Lock className="w-3.5 h-3.5 shrink-0" />,
          label: "รอมีที่ปรึกษา",
          className: "bg-status-neutral-bg text-status-neutral-fg",
        };

    const phaseATitle = !hasAdvisorLocked
      ? isPendingAdvisor
        ? "รออาจารย์ที่ปรึกษาตอบรับคำขอ"
        : "ขั้นตอนที่ 1: จัดกลุ่มและเลือกอาจารย์ที่ปรึกษา"
      : isConditionalPassed
      ? "สอบหัวข้อผ่านแบบมีเงื่อนไข • รอส่งงานแก้ไข"
      : isDefenseRevision || isDefenseMissed
      ? "ต้องนัดสอบนำเสนอหัวข้อรอบใหม่"
      : isDefenseInProgress
      ? "กำลังดำเนินการสอบนำเสนอหัวข้อ"
      : isDefenseScheduled
      ? "มีกำหนดการสอบนำเสนอหัวข้อแล้ว"
      : isInstructorRequested
      ? "ยื่นขอวันสอบแล้ว • รออาจารย์ประจำวิชาเคาะตาราง"
      : isExpertAccepted
      ? "ผู้เชี่ยวชาญตอบรับแล้ว • พร้อมยื่นเสนอวันสอบ"
      : isExpertPending
      ? "รออาจารย์ผู้เชี่ยวชาญตอบรับคำเชิญ"
      : isTk1Approved
      ? "แบบ ทค.1 อนุมัติครบ 3 ท่านแล้ว • เชิญผู้เชี่ยวชาญ"
      : isTk1ChangesRequested
      ? "แบบ ทค.1 ถูกส่งกลับให้แก้ไข"
      : isTk1PendingDeptHead
      ? "รอหัวหน้าแผนกวิชาลงนามอนุมัติ ทค.1 (3/3)"
      : isTk1InstructorApproved
      ? "อาจารย์ประจำวิชาลงนาม ทค.1 แล้ว (2/3) • พร้อมส่งหัวหน้าแผนก"
      : isTk1PendingInstructor
      ? "รออาจารย์ประจำวิชาตรวจสอบ ทค.1 (2/3)"
      : "ขั้นตอนถัดไป: ยื่นแบบเสนอหัวข้อโครงงาน (ทค.1)";

    const phaseADescription = !hasAdvisorLocked
      ? isPendingAdvisor
        ? "ส่งคำขอไปยังอาจารย์ที่ปรึกษาแล้ว สามารถติดตามสถานะหรือยกเลิกเพื่อเปลี่ยนอาจารย์ได้"
        : "เชิญเพื่อนร่วมกลุ่ม (ถ้ามี) และส่งคำขอถึงอาจารย์ที่ปรึกษาเพื่อเปิดขั้นตอนยื่นแบบ ทค.1"
      : (isDefenseScheduled || isDefenseInProgress) && defense?.scheduledDate
      ? `นัดหมายวันที่ ${new Date(defense.scheduledDate).toLocaleString("th-TH", {
          dateStyle: "medium",
          timeStyle: "short",
        })} • ห้อง ${defense?.room || "ห้องสอบโครงงาน"}`
      : isTk1ChangesRequested || isConditionalPassed || isDefenseRevision || isDefenseMissed
      ? defense?.tk1DeptHeadComment ||
        defense?.tk1InstructorComment ||
        defense?.conditionNote ||
        defense?.examNote ||
        "โปรดตรวจสอบข้อเสนอแนะจากคณะกรรมการและดำเนินการแก้ไขในหน้า ทค.1"
      : isTk1Approved
      ? "เชิญอาจารย์ผู้เชี่ยวชาญเข้าร่วมเป็นกรรมการสอบและเสนอวันนัดสอบหัวข้อ"
      : isTk1InstructorApproved
      ? "ตรวจสอบไฟล์ ทค.1 ที่อาจารย์ประจำวิชาลงนามเตรียมไว้ให้ แล้วกดส่งต่อให้หัวหน้าแผนกวิชา (3/3)"
      : isTk1PendingInstructor || isTk1PendingDeptHead
      ? "เอกสาร ทค.1 กำลังอยู่ระหว่างการพิจารณาตามลำดับขั้น เมื่อครบ 3 ท่านจะปลดล็อกการนัดสอบหัวข้อ"
      : "กรอกข้อมูลโครงงานและแนบไฟล์แบบ ทค.1 เพื่อส่งให้อาจารย์ประจำวิชาและหัวหน้าแผนกพิจารณา";

    const phaseAFocusTone =
      isTk1ChangesRequested || isDefenseRevision || isDefenseMissed
        ? "bg-status-danger-bg/65 border-rose-200"
        : isConditionalPassed
        ? "bg-status-warning-bg/75 border-amber-200"
        : isDefenseInProgress || isDefenseScheduled
        ? "bg-status-info-bg/70 border-blue-200"
        : "bg-gradient-to-br from-emerald-50/55 via-surface to-surface border-hairline";

    return (
      <div className="space-y-5 sm:space-y-6">
        {/* Compact Project Identity Header (Shared by Both Phases) */}
        <div className="bg-surface rounded-3xl border border-hairline p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="font-mono font-semibold text-ink bg-canvas px-3 py-1 rounded-full">
                {group.projectCode || "รอรหัสโครงงาน"}
              </span>
              <span className="text-ink-muted">
                ภาคเรียน {semesterConfig?.semester || 1}/{semesterConfig?.academicYear || "2569"}
              </span>
              {matchedTrack && (
                <span className="px-2.5 py-1 rounded-full bg-status-info-bg text-status-info-fg font-semibold">
                  {getProgramLevelLabel(matchedTrack.level)} • {matchedTrack.majorName} ({semesterConfig.totalWeeks} สัปดาห์)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${heroBadge.className}`}
              >
                {heroBadge.icon}
                <span>{heroBadge.label}</span>
              </span>
              <Link
                href={`/projects/${group.id}`}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-canvas hover:bg-surface-tonal text-xs font-medium text-ink-secondary transition"
              >
                <span>แฟ้มโครงงาน</span>
              </Link>
            </div>
          </div>

          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight leading-snug">
              {group.titleTh}
            </h1>
            {group.titleEn && (
              <p className="text-xs sm:text-sm text-ink-muted font-normal truncate mt-0.5">
                {group.titleEn}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted pt-1">
            <span>
              ที่ปรึกษา:{" "}
              <strong className="text-ink font-semibold">
                {group.advisor?.name
                  ? `${group.advisor.name}${!group.isLocked ? " (รอตอบรับ)" : ""}`
                  : "ยังไม่มีที่ปรึกษา"}
              </strong>
            </span>
            <span>
              ประจำวิชา:{" "}
              <strong className="text-ink font-semibold">
                {matchedTrack?.instructor?.name || "ตามสาขางาน"}
              </strong>
            </span>
            <span>
              สมาชิก: <strong className="text-ink font-medium">{membersText}</strong>
            </span>
          </div>

          {isDefensePassed && (
            <div className="pt-3 border-t border-hairline/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink">ความคืบหน้าโดยรวม</span>
                  <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary-on-container font-bold">
                    {overallProgressPercent}%
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-ink-muted font-medium">
                  <span>บทที่ 1–5: {approvedChaptersCount}/5</span>
                  <span>ทค.2: {tk2ApprovedCount}/{totalWeeks} สัปดาห์</span>
                  {courseAssignments.length > 0 && (
                    <span>สอบย่อย: {assignmentsApprovedCount}/{courseAssignments.length}</span>
                  )}
                  {tk2PendingCount > 0 && <span>รอตรวจ: {tk2PendingCount}</span>}
                </div>
              </div>
              <div className="h-2 rounded-full bg-canvas overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${overallProgressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* =====================================================================
            PHASE A: ก่อนผ่านสอบนำเสนอหัวข้อ (Focus on Getting Defense Approved)
           ===================================================================== */}
        {!isDefensePassed ? (
          <div className="space-y-5">
            {/* A1. Next Action Focus Card */}
            <div className={`rounded-3xl border p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${phaseAFocusTone}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <span className="inline-block text-[11px] font-semibold text-primary uppercase tracking-wider">
                    สิ่งที่ต้องดำเนินการตอนนี้
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-ink leading-snug">
                    {phaseATitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed max-w-2xl">
                    {phaseADescription}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  {defense?.tk1FileUrl && (
                    <a
                      href={defense.tk1FileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-full bg-surface border border-hairline hover:bg-surface-tonal text-ink-secondary font-semibold text-xs sm:text-sm transition"
                    >
                      <FileText className="w-4 h-4" />
                      <span>ดูไฟล์ ทค.1</span>
                    </a>
                  )}
                  <Link
                    href={quickActionUrl}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full font-semibold text-sm text-white bg-primary hover:bg-primary-hover active:scale-[0.99] shadow-sm transition"
                  >
                    <span>{quickActionLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              </div>
            </div>

            {/* A2. 4-Step Visual Stepper to Topic Defense */}
            <div className="bg-surface rounded-3xl border border-hairline p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-primary-container text-primary-on-container flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-ink">
                      เส้นทาง 4 ด่านสู่การสอบนำเสนอหัวข้อ
                    </h3>
                    <p className="text-xs text-ink-muted">
                      ความคืบหน้ารวมระยะเตรียมหัวข้อ ({completedMajorSteps} / 5 ขั้นตอนหลัก)
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {/* Step 1: Advisor */}
                <div
                  className={`p-3.5 rounded-2xl flex items-start gap-3 ${
                    hasAdvisorLocked
                      ? "bg-status-success-bg/75"
                      : isPendingAdvisor
                      ? "bg-status-warning-bg/85"
                      : "bg-canvas/80"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 ${
                      hasAdvisorLocked
                        ? "bg-emerald-600 text-white"
                        : isPendingAdvisor
                        ? "bg-amber-500 text-white"
                        : "bg-surface text-ink-muted border border-hairline"
                    }`}
                  >
                    {hasAdvisorLocked ? <Check className="w-3.5 h-3.5" /> : "1"}
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block">1. กลุ่ม & ที่ปรึกษา</span>
                    <span className="text-[11px] text-ink-secondary block truncate mt-0.5">
                      {group.advisor?.name || "ยังไม่ได้เลือก"}
                    </span>
                    <span className="text-[11px] font-medium text-ink-muted block mt-0.5">
                      {hasAdvisorLocked
                        ? "ตอบรับกลุ่มแล้ว (1/3)"
                        : isPendingAdvisor
                        ? "รออาจารย์กดยอมรับ"
                        : "รอส่งคำขอที่ปรึกษา"}
                    </span>
                  </div>
                </div>

                {/* Step 2: Track Instructor */}
                <div
                  className={`p-3.5 rounded-2xl flex items-start gap-3 ${
                    isTk1PassedInstructor
                      ? "bg-status-success-bg/75"
                      : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                      ? "bg-status-danger-bg/85"
                      : isTk1PendingInstructor
                      ? "bg-status-warning-bg/85"
                      : "bg-canvas/80"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 ${
                      isTk1PassedInstructor
                        ? "bg-emerald-600 text-white"
                        : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                        ? "bg-rose-600 text-white"
                        : isTk1PendingInstructor
                        ? "bg-amber-500 text-white"
                        : "bg-surface text-ink-muted border border-hairline"
                    }`}
                  >
                    {isTk1PassedInstructor ? <Check className="w-3.5 h-3.5" /> : "2"}
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block">2. ประจำวิชาตรวจ ทค.1</span>
                    <span className="text-[11px] text-ink-secondary block truncate mt-0.5">
                      {matchedTrack?.instructor?.name || "อาจารย์ประจำวิชา"}
                    </span>
                    <span className="text-[11px] font-medium text-ink-muted block mt-0.5">
                      {isTk1PassedInstructor
                        ? "อนุมัติแล้ว (2/3)"
                        : tk1Status === "CHANGES_REQUESTED_INSTRUCTOR"
                        ? "ส่งกลับให้แก้ไข ทค.1"
                        : isTk1PendingInstructor
                        ? "รอตรวจสอบ ทค.1"
                        : hasAdvisorLocked
                        ? "รอยื่นแบบ ทค.1"
                        : "รอผ่านด่าน 1"}
                    </span>
                  </div>
                </div>

                {/* Step 3: Dept Head */}
                <div
                  className={`p-3.5 rounded-2xl flex items-start gap-3 ${
                    isTk1Approved
                      ? "bg-status-success-bg/75"
                      : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                      ? "bg-status-danger-bg/85"
                      : isTk1PendingDeptHead || isTk1InstructorApproved
                      ? "bg-status-info-bg/85"
                      : "bg-canvas/80"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 ${
                      isTk1Approved
                        ? "bg-emerald-600 text-white"
                        : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                        ? "bg-rose-600 text-white"
                        : isTk1PendingDeptHead || isTk1InstructorApproved
                        ? "bg-blue-600 text-white"
                        : "bg-surface text-ink-muted border border-hairline"
                    }`}
                  >
                    {isTk1Approved ? <Check className="w-3.5 h-3.5" /> : "3"}
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block">3. หัวหน้าแผนกลงนาม</span>
                    <span className="text-[11px] text-ink-secondary block truncate mt-0.5">
                      อนุมัติหัวข้อ ทค.1 (3/3)
                    </span>
                    <span className="text-[11px] font-medium text-ink-muted block mt-0.5">
                      {isTk1Approved
                        ? "อนุมัติครบ 3/3 ท่าน"
                        : tk1Status === "CHANGES_REQUESTED_DEPT_HEAD"
                        ? "ส่งกลับให้แก้ไข ทค.1"
                        : isTk1PendingDeptHead
                        ? "รอหัวหน้าแผนกลงนาม"
                        : isTk1InstructorApproved
                        ? "พร้อมกดส่งหัวหน้าแผนก (3/3)"
                        : "รอผ่านด่าน 2"}
                    </span>
                  </div>
                </div>

                {/* Step 4: Topic Defense Exam */}
                <div
                  className={`p-3.5 rounded-2xl flex items-start gap-3 ${
                    isConditionalPassed
                      ? "bg-status-warning-bg/85"
                      : isDefenseRevision || isDefenseMissed
                      ? "bg-status-danger-bg/85"
                      : isDefenseInProgress || isDefenseScheduled || isTk1Approved
                      ? "bg-status-info-bg/85"
                      : "bg-canvas/80"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 ${
                      isConditionalPassed
                        ? "bg-amber-500 text-white"
                        : isDefenseRevision || isDefenseMissed
                        ? "bg-rose-600 text-white"
                        : isDefenseInProgress || isDefenseScheduled || isTk1Approved
                        ? "bg-blue-600 text-white"
                        : "bg-surface text-ink-muted border border-hairline"
                    }`}
                  >
                    4
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block">4. สอบนำเสนอหัวข้อ</span>
                    <span className="text-[11px] text-ink-secondary block truncate mt-0.5">
                      {defense?.expert?.name
                        ? `ผู้เชี่ยวชาญ: ${defense.expert.name}`
                        : isTk1Approved
                        ? "เชิญผู้เชี่ยวชาญร่วมสอบ"
                        : "รออนุมัติครบ 3 ท่าน"}
                    </span>
                    <span className="text-[11px] font-medium text-ink-muted block mt-0.5">
                      {isConditionalPassed
                        ? "ผ่านมีเงื่อนไข (รอส่งแก้)"
                        : isDefenseInProgress
                        ? "กำลังดำเนินการสอบ"
                        : isDefenseMissed
                        ? "ขาดสอบ (เปิดให้นัดใหม่)"
                        : isDefenseRevision
                        ? "ให้สอบแก้ตัวใหม่"
                        : isDefenseScheduled && defense?.scheduledDate
                        ? new Date(defense.scheduledDate).toLocaleString("th-TH", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : isInstructorRequested
                        ? "รอประจำวิชาเคาะตาราง"
                        : isExpertAccepted
                        ? "พร้อมยื่นเสนอวันสอบ"
                        : isExpertPending
                        ? "รอผู้เชี่ยวชาญตอบรับ"
                        : isTk1Approved
                        ? "ปลดล็อกการนัดสอบแล้ว"
                        : "ล็อกรอผล ทค.1"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* =====================================================================
             PHASE B: หลังผ่านสอบนำเสนอหัวข้อแล้ว (Focus on Chapters & Weekly TK2)
             ===================================================================== */
          <div className="space-y-5">
            {/* B1. Focus Strip: What to Do Now (2 cards side-by-side on PC / stacked on Mobile) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Focus Card 1: Current Week TK2 */}
              <div className="bg-surface rounded-3xl border border-hairline p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-muted">
                      รายงานประจำสัปดาห์ (ทค.2)
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        tk2CurrentWeekSub?.status === "APPROVED"
                          ? "bg-status-success-bg text-status-success-fg"
                          : tk2CurrentWeekSub?.status?.includes("CHANGES_REQUESTED")
                          ? "bg-status-danger-bg text-status-danger-fg"
                          : tk2CurrentWeekSub &&
                            ["SUBMITTED_TIER1", "SUBMITTED_TIER2"].includes(
                              tk2CurrentWeekSub.status
                            )
                          ? "bg-status-info-bg text-status-info-fg"
                          : "bg-status-warning-bg text-status-warning-fg"
                      }`}
                    >
                      {tk2CurrentWeekSub?.status === "APPROVED"
                        ? "อนุมัติสัปดาห์นี้แล้ว"
                        : tk2CurrentWeekSub?.status?.includes("CHANGES_REQUESTED")
                        ? "แจ้งให้แก้ไข"
                        : tk2CurrentWeekSub &&
                          ["SUBMITTED_TIER1", "SUBMITTED_TIER2"].includes(
                            tk2CurrentWeekSub.status
                          )
                        ? "รออาจารย์ตรวจ"
                        : daysRemainingText}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-ink">
                    สัปดาห์ที่ {currentWeek} / {totalWeeks}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    กำหนดรอบสัปดาห์นี้: {currentWeekDueFormatted} • ผ่านแล้ว {tk2ApprovedCount}/{totalWeeks} สัปดาห์
                    {overdueTk2Count > 0 && (
                      <span className="text-rose-600 font-semibold"> • ค้างส่ง {overdueTk2Count} สัปดาห์</span>
                    )}
                  </p>
                </div>

                <Link
                  href="/tk2"
                  className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
                    !tk2CurrentWeekSub || tk2CurrentWeekSub.status?.includes("CHANGES_REQUESTED")
                      ? "bg-primary hover:bg-primary-hover text-white shadow-sm"
                      : "bg-canvas hover:bg-surface-tonal text-ink-secondary"
                  }`}
                >
                  {(!tk2CurrentWeekSub ||
                    tk2CurrentWeekSub.status?.includes("CHANGES_REQUESTED")) && (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {tk2CurrentWeekSub?.status?.includes("CHANGES_REQUESTED")
                      ? `แก้ไข ทค.2 สัปดาห์ที่ ${currentWeek}`
                      : !tk2CurrentWeekSub
                      ? `ส่งรายงาน ทค.2 สัปดาห์ที่ ${currentWeek}`
                      : `ดูตาราง ทค.2 ทั้ง ${totalWeeks} สัปดาห์`}
                  </span>
                </Link>
              </div>

              {/* Focus Card 2: Current Active Chapter */}
              <div className="bg-surface rounded-3xl border border-hairline p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-muted">
                      เล่มรายงานโครงงาน (5 บท)
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        approvedChaptersCount >= 5
                          ? "bg-status-success-bg text-status-success-fg"
                          : activeChapterItem?.statusBadge.colorClass ||
                            "bg-status-neutral-bg text-status-neutral-fg"
                      }`}
                    >
                      {approvedChaptersCount >= 5
                        ? "ผ่านครบ 5 บทแล้ว"
                        : activeChapterItem?.statusBadge.label || "พร้อมดำเนินการ"}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-ink truncate">
                    {approvedChaptersCount >= 5
                      ? "จัดเตรียมเล่มสมบูรณ์และแบบฟอร์ม ทค."
                      : activeChapterItem?.title || `บทที่ ${activeChIndex + 1}`}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    อนุมัติแล้ว {approvedChaptersCount} จาก 5 บท
                    {activeChapterItem?.dateLabel ? ` • ${activeChapterItem.dateLabel}` : ""}
                  </p>

                  {/* Compact 5-Chapter Status Dots (no duplicate list) */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {chapterRows.map((ch) => {
                      const st = chapters[ch.sequence - 1]?.submissions[0]?.status;
                      const pillTone = ch.isApproved
                        ? "bg-emerald-600 text-white"
                        : ch.isLocked
                        ? "bg-canvas text-ink-muted border border-hairline"
                        : st?.includes("CHANGES_REQUESTED")
                        ? "bg-rose-600 text-white"
                        : st?.includes("SUBMITTED")
                        ? "bg-sky-600 text-white"
                        : "bg-primary-container text-primary-on-container";
                      return (
                        <Link
                          key={ch.id}
                          href={`/chapters/${ch.code}`}
                          title={ch.title}
                          className={`h-6 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center transition hover:opacity-90 ${pillTone}`}
                        >
                          บท {ch.sequence}
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <Link
                  href={
                    approvedChaptersCount >= 5
                      ? "/chapters"
                      : activeChapterItem?.actionUrl || "/chapters"
                  }
                  className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
                    approvedChaptersCount < 5 && activeChapterItem?.isPrimaryAction
                      ? "bg-primary hover:bg-primary-hover text-white shadow-sm"
                      : "bg-canvas hover:bg-surface-tonal text-ink-secondary"
                  }`}
                >
                  {approvedChaptersCount < 5 && activeChapterItem?.isPrimaryAction && (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>
                    {approvedChaptersCount >= 5
                      ? "เปิดหน้าเล่มรายงาน บทที่ 1–5"
                      : activeChapterItem?.isPrimaryAction
                      ? `อัปโหลดบทที่ ${activeChapterItem.sequence}`
                      : `เปิดดูบทที่ ${activeChapterItem?.sequence || 1}`}
                  </span>
                </Link>
              </div>
            </div>

            {/* B2. Latest Feedback (Full Width) */}
            <div className="bg-surface rounded-3xl border border-hairline p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
                  <div className="flex items-center gap-2 pb-2.5 border-b border-hairline">
                    <MessageSquare className="w-4 h-4 text-amber-500" strokeWidth={1.75} />
                    <h3 className="text-sm font-semibold text-ink">ข้อเสนอแนะล่าสุด</h3>
                  </div>

                  {tk1OrDefenseFeedback ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-800 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                            {tk1OrDefenseFeedback.reviewerName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink truncate">
                              {tk1OrDefenseFeedback.reviewerName}
                            </div>
                            <div className="text-[11px] text-ink-muted">
                              {tk1OrDefenseFeedback.date
                                ? new Date(tk1OrDefenseFeedback.date).toLocaleDateString("th-TH", {
                                    day: "numeric",
                                    month: "short",
                                    year: "2-digit",
                                  })
                                : "ขั้นตอน ทค.1"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${tk1OrDefenseFeedback.badgeClass}`}
                        >
                          {tk1OrDefenseFeedback.badgeLabel}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-canvas/80">
                        <ExpandableText
                          text={tk1OrDefenseFeedback.comment}
                          modalTitle={`ข้อเสนอแนะ: ${tk1OrDefenseFeedback.reviewerName}`}
                          previewChars={150}
                          maxLines={3}
                          quote
                          className="text-xs text-ink-secondary italic leading-relaxed"
                        />
                      </div>

                      <Link
                        href={tk1OrDefenseFeedback.linkUrl}
                        className="font-semibold text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>{tk1OrDefenseFeedback.linkLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : latestFeedback ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-slate-800 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                            {latestFeedback.reviewer?.name?.charAt(0) || "อ"}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink truncate">
                              {latestFeedback.reviewer?.name || "อาจารย์ผู้ตรวจ"}
                            </div>
                            <div className="text-[11px] text-ink-muted">
                              {latestFeedback.createdAt
                                ? new Date(latestFeedback.createdAt).toLocaleDateString("th-TH", {
                                    day: "numeric",
                                    month: "short",
                                    year: "2-digit",
                                  })
                                : ""}
                            </div>
                          </div>
                        </div>
                        {latestFeedback.action === "REQUEST_CHANGES" ||
                        latestFeedback.submission?.status?.includes("CHANGES_REQUESTED") ? (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-danger-bg text-status-danger-fg shrink-0">
                            แจ้งให้แก้ไข
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-status-success-bg text-status-success-fg shrink-0">
                            เห็นชอบ / ผ่าน
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 rounded-2xl bg-canvas/80">
                        <ExpandableText
                          text={latestFeedback.comment}
                          modalTitle={`ข้อเสนอแนะจาก ${latestFeedback.reviewer?.name || "อาจารย์ผู้ตรวจ"}`}
                          previewChars={150}
                          maxLines={3}
                          quote
                          className="text-xs text-ink-secondary italic leading-relaxed"
                        />
                      </div>

                      <Link
                        href={formatSubmissionActionUrl(latestFeedback.submission)}
                        className="font-semibold text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>ดูข้อเสนอแนะทั้งหมด ({feedbacksCount})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-ink-muted">
                      ยังไม่มีข้อเสนอแนะใหม่จากอาจารย์
                    </div>
                  )}
            </div>
          </div>
        )}
      </div>
    );
  }


  // ==========================================
  // 2. ADVISOR DASHBOARD
  // ==========================================
  if (user.role === "ADVISOR") {
    const [
      pendingReviews,
      pendingReviewsTotalCount,
      recentlyReviewed,
      advisedGroups,
      pendingRequests,
      upcomingDefenses,
      expertPendingCount,
      conditionalPendingCount,
    ] = await Promise.all([
      prisma.submission.findMany({
        where: {
          status: "SUBMITTED_TIER1",
          group: { advisorId: user.id },
        },
        select: {
          id: true,
          submittedAt: true,
          weekNumber: true,
          group: { select: { id: true, projectCode: true, titleTh: true } },
          task: { select: { title: true, code: true } },
          submittedBy: { select: { id: true, name: true } },
        },
        orderBy: { submittedAt: "asc" },
        take: 5,
      }),
      prisma.submission.count({
        where: {
          status: "SUBMITTED_TIER1",
          group: { advisorId: user.id },
        },
      }),
      prisma.feedback.findMany({
        where: { reviewerId: user.id },
        select: {
          id: true,
          action: true,
          comment: true,
          createdAt: true,
          submission: {
            select: {
              weekNumber: true,
              task: { select: { title: true, code: true } },
              group: { select: { id: true, projectCode: true, titleTh: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.projectGroup.findMany({
        where: {
          advisorId: user.id,
          isLocked: true,
        },
        include: {
          track: { select: { level: true, majorName: true, totalWeeks: true } },
          members: { select: { user: { select: { name: true } } } },
          topicDefense: true,
          submissions: {
            select: {
              id: true,
              updatedAt: true,
              submittedAt: true,
              status: true,
              task: { select: { code: true, title: true } },
            },
            orderBy: { updatedAt: "desc" },
            take: 1,
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.projectGroup.findMany({
        where: {
          advisorId: user.id,
          status: "PENDING_ADVISOR",
          isLocked: false,
        },
        include: {
          members: { select: { user: { select: { name: true, studentCode: true } } } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.topicDefense.findMany({
        where: {
          OR: [
            { group: { advisorId: user.id } },
            { expertId: user.id, expertStatus: "ACCEPTED" },
          ],
          status: { in: ["IN_PROGRESS", "SCHEDULED", "INSTRUCTOR_REQUESTED"] },
        },
        select: {
          id: true,
          status: true,
          expertId: true,
          expertStatus: true,
          scheduledDate: true,
          proposedDate: true,
          room: true,
          group: {
            select: {
              id: true,
              projectCode: true,
              titleTh: true,
              advisorId: true,
            },
          },
        },
        orderBy: [{ scheduledDate: "asc" }, { proposedDate: "asc" }],
        take: 6,
      }),
      prisma.topicDefense.count({
        where: {
          expertId: user.id,
          expertStatus: "PENDING",
          status: { notIn: ["PASSED", "CONDITIONAL_PASSED"] },
        },
      }),
      prisma.topicDefense.count({
        where: {
          status: "CONDITIONAL_PASSED",
          conditionCleared: false,
          OR: [
            {
              group: { advisorId: user.id },
              advisorClearedAt: null,
              OR: [
                { requireAdvisorClearance: true },
                {
                  requireAdvisorClearance: false,
                  requireExpertClearance: false,
                  requireInstructorClearance: false,
                },
              ],
            },
            {
              expertId: user.id,
              requireExpertClearance: true,
              expertClearedAt: null,
            },
          ],
        },
      }),
    ]);

    const defenseActionCount = expertPendingCount + conditionalPendingCount;
    const missingSignature = !user.savedSignatureUrl;
    const missingExpertise = !user.expertise?.trim();
    const totalPendingActions =
      pendingRequests.length + defenseActionCount + pendingReviewsTotalCount;

    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
            <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">
              อาจารย์ (ที่ปรึกษา / กรรมการผู้เชี่ยวชาญ)
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            แดชบอร์ดอาจารย์
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            รวมงานที่ต้องตัดสินใจวันนี้ • คิวตรวจเอกสาร • ตารางนัดสอบที่ปรึกษาและผู้เชี่ยวชาญ
          </p>
        </div>

        {/* Setup Readiness Strip (auto-hides once both signature and expertise are saved) */}
        {(missingSignature || missingExpertise) && (
          <div className="p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-indigo-950">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <div>
                <span className="font-bold">แนะนำตั้งค่าโปรไฟล์ให้พร้อมใช้งาน: </span>
                <span className="text-indigo-800">
                  {[
                    missingSignature ? "ยังไม่ได้บันทึกลายเซ็นอิเล็กทรอนิกส์ส่วนตัว" : null,
                    missingExpertise ? "ยังไม่ได้ระบุความเชี่ยวชาญในทำเนียบอาจารย์" : null,
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </span>
              </div>
            </div>
            <Link
              href="/settings"
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition"
            >
              ตั้งค่าตอนนี้ →
            </Link>
          </div>
        )}

        {/* Top Metric Cards (4 Columns) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/advisor/requests"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-rose-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">คำขอเป็นที่ปรึกษาใหม่</span>
              {pendingRequests.length > 0 && (
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
              )}
            </div>
            <div className="text-3xl font-black text-rose-600 mt-2">{pendingRequests.length}</div>
            <p className="text-xs text-slate-400 mt-1 group-hover:text-rose-600 transition flex items-center gap-1">
              <span>{pendingRequests.length > 0 ? "รอลงนาม ทค.1 (ด่าน 1/3)" : "ไม่มีคำขอค้าง"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </p>
          </Link>

          <Link
            href="/review/tier1"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-amber-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">รอตรวจเอกสาร (บทที่ 1–5 / ทค.2)</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  pendingReviewsTotalCount > 0 ? "bg-amber-500 animate-pulse" : "bg-slate-300"
                }`}
              />
            </div>
            <div className="text-3xl font-black text-amber-600 mt-2">{pendingReviewsTotalCount}</div>
            <p className="text-xs text-slate-400 mt-1 group-hover:text-amber-700 transition flex items-center gap-1">
              <span>{pendingReviewsTotalCount > 0 ? "คลิกเพื่อเปิดคิวตรวจ" : "ไม่มีเอกสารค้าง"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </p>
          </Link>

          <Link
            href="/defense"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-violet-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">คำเชิญสอบ & รับรองงานแก้</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  defenseActionCount > 0 ? "bg-violet-600 animate-pulse" : "bg-slate-300"
                }`}
              />
            </div>
            <div className="text-3xl font-black text-violet-700 mt-2">{defenseActionCount}</div>
            <p className="text-xs text-slate-400 mt-1">
              เชิญสอบ {expertPendingCount} • รับรองเงื่อนไข {conditionalPendingCount}
            </p>
          </Link>

          <Link
            href="/projects"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-purple-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">โครงงานในความดูแล</span>
              <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
            </div>
            <div className="text-3xl font-black text-purple-700 mt-2">{advisedGroups.length}</div>
            <p className="text-xs text-slate-400 mt-1">กลุ่มที่ตอบรับเป็นที่ปรึกษาแล้ว</p>
          </Link>
        </div>

        {/* Main 2-Column Action-First Split Layout (LG 7 : 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols): Unified My Action Queue */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            {totalPendingActions > 0 ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-black text-slate-800">
                      คิวงานที่ต้องดำเนินการตอนนี้ ({totalPendingActions} รายการ)
                    </h3>
                  </div>
                </div>

                {/* 1) Urgent Advisor Requests */}
                {pendingRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-rose-700 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        คำขอเป็นที่ปรึกษา & ลงนาม ทค.1 ({pendingRequests.length})
                      </span>
                      <Link
                        href="/advisor/requests"
                        className="font-bold text-rose-700 hover:underline flex items-center gap-1"
                      >
                        จัดการทั้งหมด <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {pendingRequests.slice(0, 3).map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl border border-rose-200 bg-rose-50/40 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-800 font-mono">
                              {req.projectCode || "NEW"}
                            </span>
                            <span className="font-bold text-slate-800 truncate">{req.titleTh}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            สมาชิก: {req.members.map((m: any) => m.user?.name).join(", ")}
                          </p>
                        </div>
                        <Link
                          href="/advisor/requests"
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 transition"
                        >
                          ไปลงนาม ทค.1
                        </Link>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2) Defense Invites & Conditional Clearances */}
                {defenseActionCount > 0 && (
                  <div className="p-3.5 rounded-xl border border-violet-200 bg-violet-50/60 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="font-bold text-violet-950 block">
                        งานสอบหัวข้อรอดำเนินการ ({defenseActionCount} รายการ)
                      </span>
                      <p className="text-[11px] text-violet-800">
                        คำเชิญผู้เชี่ยวชาญ {expertPendingCount} รายการ • รอรับรองงานแก้เงื่อนไข {conditionalPendingCount} กลุ่ม
                      </p>
                    </div>
                    <Link
                      href="/defense"
                      className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs shrink-0 transition"
                    >
                      เปิดหน้าสอบ
                    </Link>
                  </div>
                )}

                {/* 3) Tier 1 Document Review Queue */}
                {pendingReviews.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        เอกสารรอตรวจขั้นต้น ({pendingReviewsTotalCount})
                      </span>
                      <Link
                        href="/review/tier1"
                        className="font-bold text-purple-700 hover:underline flex items-center gap-1"
                      >
                        ดูคิวทั้งหมด <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {pendingReviews.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[10px] font-black px-2 py-0.2 rounded bg-purple-100 text-purple-800">
                              {item.group?.projectCode || "รอรหัส"}
                            </span>
                            <span className="font-bold text-slate-800 truncate">
                              {item.task?.title || "เอกสารโครงงาน"}
                              {item.weekNumber ? ` (สัปดาห์ที่ ${item.weekNumber})` : ""}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.group.titleTh} • ผู้ส่ง: {item.submittedBy?.name || "นักศึกษา"}
                          </p>
                        </div>

                        <Link
                          href="/review/tier1"
                          className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 transition shrink-0 shadow-2xs"
                        >
                          พิจารณา
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-800">
                      บันทึกการพิจารณาเอกสารล่าสุดของท่าน
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    เคลียร์งานค้างครบทั้งหมดแล้ว ✓
                  </span>
                </div>

                {recentlyReviewed.length > 0 ? (
                  <div className="space-y-2.5">
                    {recentlyReviewed.map((fb) => (
                      <div
                        key={fb.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50/70 transition flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-purple-100 text-purple-800">
                              {fb.submission?.group?.projectCode || "-"}
                            </span>
                            <span className="font-bold text-slate-800 truncate">
                              {fb.submission?.task?.title || "เอกสารโครงงาน"}
                              {fb.submission?.weekNumber
                                ? ` (สัปดาห์ที่ ${fb.submission.weekNumber})`
                                : ""}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-1 italic mb-1">
                            &ldquo;{fb.comment}&rdquo;
                          </p>
                          <span className="text-[10px] text-slate-400">
                            {new Date(fb.createdAt).toLocaleDateString("th-TH", {
                              day: "numeric",
                              month: "short",
                              year: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                            fb.action === "APPROVE"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : fb.action === "UNDO_APPROVAL"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {fb.action === "APPROVE"
                            ? "เห็นชอบส่งต่อ"
                            : fb.action === "UNDO_APPROVAL"
                            ? "ถอนความเห็นชอบ"
                            : "ส่งกลับแก้ไข"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-xs text-slate-400 space-y-1">
                    <p>ไม่มีงานค้างรอดำเนินการในขณะนี้</p>
                    <p className="text-[11px]">เมื่อนักศึกษาส่งคำขอหรือเอกสารเข้ามา ระบบจะแสดงที่นี่ทันที</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column (5 cols): Upcoming Defense Appointments & Group Health */}
          <div className="lg:col-span-5 space-y-4">

            {/* Upcoming Defense Appointments (Both as Advisor and as Expert!) */}
            <div className="bg-white rounded-2xl border border-purple-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-purple-100">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-purple-600" />
                  <h4 className="text-xs font-bold text-purple-900 uppercase tracking-wider">
                    ตารางนัดสอบหัวข้อของฉัน (ที่ปรึกษา & ผู้เชี่ยวชาญ)
                  </h4>
                </div>
                <Link href="/defense" className="text-xs font-bold text-purple-700 hover:underline">
                  ดูทั้งหมด →
                </Link>
              </div>

              {upcomingDefenses.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">
                  ยังไม่มีตารางนัดสอบหัวข้อในขณะนี้
                </div>
              ) : (
                <div className="space-y-2">
                  {upcomingDefenses.map((ud) => {
                    const isMyAdvisee = ud.group?.advisorId === user.id;
                    const displayDate = ud.scheduledDate || ud.proposedDate;
                    return (
                      <Link
                        key={ud.id}
                        href="/defense"
                        className="p-3 rounded-xl bg-purple-50/50 hover:bg-purple-50 border border-purple-100 text-xs flex items-center justify-between gap-2 transition block"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-purple-950 font-mono">
                              {ud.group?.projectCode || "-"}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                isMyAdvisee
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-purple-200 text-purple-900"
                              }`}
                            >
                              {isMyAdvisee ? "👨‍🏫 ที่ปรึกษา" : "🎓 ผู้เชี่ยวชาญ"}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              {ud.status === "IN_PROGRESS"
                                ? "🎙️ กำลังสอบ"
                                : ud.status === "SCHEDULED"
                                ? "อนุญาตสอบแล้ว"
                                : "รออนุญาตสอบ"}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 truncate mt-1">
                            {ud.group?.titleTh || "-"}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            ห้องสอบ: {ud.room || "รอระบุ"}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-purple-800 shrink-0 text-right">
                          {displayDate
                            ? new Date(displayDate).toLocaleString("th-TH", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "-"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Advised Groups Health Tracker Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-purple-600" />
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    สถานะสุขภาพกลุ่มในความดูแล ({advisedGroups.length} กลุ่ม)
                  </h4>
                </div>
                <Link href="/projects" className="text-xs font-bold text-purple-700 hover:underline">
                  ดูทั้งหมด
                </Link>
              </div>

              {advisedGroups.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  ยังไม่มีโครงงานที่ตอบรับเป็นที่ปรึกษา
                </div>
              ) : (
                <div className="space-y-2">
                  {advisedGroups.slice(0, 5).map((g) => {
                    const lastActivityDate = g.submissions[0]?.updatedAt || g.updatedAt;
                    const diffDays = Math.max(
                      0,
                      Math.floor(
                        (Date.now() - new Date(lastActivityDate).getTime()) / (1000 * 60 * 60 * 24)
                      )
                    );
                    const isInactive = diffDays > 14;
                    const isRecent = diffDays <= 3;
                    const def = g.topicDefense;
                    const tk1 = def?.tk1Status || "NOT_SUBMITTED";
                    const currentStepLabel =
                      def?.status === "PASSED"
                        ? g.submissions[0]?.task?.title || "เริ่มทำบทที่ 1"
                        : def?.status === "CONDITIONAL_PASSED"
                        ? "⚠️ รอท่านรับรองงานแก้เงื่อนไข"
                        : def?.status === "IN_PROGRESS"
                        ? "🎙️ กำลังสอบหัวข้อ (ส่งความเห็น)"
                        : def?.status === "SCHEDULED"
                        ? "📅 อนุญาตสอบแล้ว"
                        : tk1 === "APPROVED"
                        ? "ทค.1 ครบ 3/3 • รอนัดสอบ"
                        : tk1 === "PENDING_DEPT_HEAD"
                        ? "ทค.1: รอหัวหน้าแผนก (3/3)"
                        : tk1 === "INSTRUCTOR_APPROVED"
                        ? "ทค.1: ผ่าน 2/3 (รอนักศึกษาส่ง 3/3)"
                        : tk1 === "PENDING_INSTRUCTOR"
                        ? "ทค.1: รอประจำวิชา (2/3)"
                        : tk1.startsWith("CHANGES_REQUESTED")
                        ? "⚠️ ทค.1 ถูกส่งกลับแก้ไข"
                        : "รอนักศึกษายื่น ทค.1";

                    return (
                      <Link
                        key={g.id}
                        href={`/projects/${g.id}`}
                        className="p-3 rounded-xl border border-slate-200 hover:border-purple-300 hover:bg-purple-50/20 flex items-center justify-between text-xs transition group block"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-purple-100 text-purple-800">
                              {g.projectCode}
                            </span>
                            {g.track && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700">
                                {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                              </span>
                            )}
                            <span className="font-bold text-slate-800 truncate">{g.titleTh}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span>
                              สถานะ: <strong className="text-slate-700 font-medium">{currentStepLabel}</strong>
                            </span>
                            <span>•</span>
                            <span
                              className={`font-semibold ${
                                isInactive
                                  ? "text-rose-600"
                                  : isRecent
                                  ? "text-emerald-600"
                                  : "text-slate-600"
                              }`}
                            >
                              {diffDays === 0
                                ? "🟢 เคลื่อนไหววันนี้"
                                : isInactive
                                ? `🔴 เงียบหาย ${diffDays} วัน`
                                : `🟡 เคลื่อนไหว ${diffDays} วันก่อน`}
                            </span>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-purple-600 transition shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. COURSE INSTRUCTOR DASHBOARD
  // ==========================================
  if (user.role === "INSTRUCTOR") {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const instructorScope = { track: { instructorId: user.id } };
    const instructedTracks = user.instructedTracks ?? [];
    const primaryTrack = instructedTracks[0] || null;
    const trackWeeksSummary = instructedTracks.length
      ? instructedTracks
          .map((t: any) => `${getProgramLevelLabel(t.level)} ${t.majorName} (${t.totalWeeks} สัปดาห์)`)
          .join(" • ")
      : "ระบบรอบส่ง ทค.2 (15–18 สัปดาห์)";

    const [
      tier2Pending,
      tier2PendingTotalCount,
      recentlyApprovedTier2,
      tk1PendingInstructorCount,
      readyOrScheduledDefenseCount,
      totalGroupsCount,
      passedDefenseGroupsCount,
      activeTerm,
      cohortGroups,
      atRiskGroups,
      upcomingDefenses,
    ] = await Promise.all([
      prisma.submission.findMany({
        where: { status: "SUBMITTED_TIER2", group: instructorScope },
        select: {
          id: true,
          submittedAt: true,
          weekNumber: true,
          group: {
            select: {
              projectCode: true,
              titleTh: true,
              advisor: { select: { name: true } },
            },
          },
          task: { select: { title: true, code: true } },
          submittedBy: { select: { name: true } },
        },
        orderBy: { submittedAt: "asc" },
        take: 5,
      }),
      prisma.submission.count({
        where: { status: "SUBMITTED_TIER2", group: instructorScope },
      }),
      prisma.feedback.findMany({
        where: { reviewerId: user.id },
        select: {
          id: true,
          action: true,
          comment: true,
          createdAt: true,
          submission: {
            select: {
              weekNumber: true,
              task: { select: { title: true, code: true } },
              group: { select: { id: true, projectCode: true, titleTh: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.topicDefense.count({
        where: {
          group: instructorScope,
          tk1Status: "PENDING_INSTRUCTOR",
        },
      }),
      prisma.topicDefense.count({
        where: {
          group: instructorScope,
          tk1Status: "APPROVED",
          status: { not: "PASSED" },
        },
      }),
      prisma.projectGroup.count({
        where: instructorScope,
      }),
      prisma.projectGroup.count({
        where: { ...instructorScope, topicDefense: { status: "PASSED" } },
      }),
      getActiveTermWithTracks(),
      prisma.projectGroup.findMany({
        where: instructorScope,
        select: {
          id: true,
          advisorId: true,
          isLocked: true,
          topicDefense: { select: { status: true, tk1Status: true } },
          submissions: {
            where: { status: "APPROVED", task: { category: { code: "CHAPTERS" } } },
            select: { taskId: true },
          },
        },
      }),
      prisma.projectGroup.findMany({
        where: {
          ...instructorScope,
          advisorId: { not: null },
          isLocked: true,
          updatedAt: { lt: fourteenDaysAgo },
        },
        select: {
          id: true,
          projectCode: true,
          titleTh: true,
          updatedAt: true,
          advisor: { select: { name: true } },
        },
        orderBy: { updatedAt: "asc" },
        take: 4,
      }),
      prisma.topicDefense.findMany({
        where: {
          status: { in: ["IN_PROGRESS", "SCHEDULED", "INSTRUCTOR_REQUESTED"] },
          group: instructorScope,
        },
        select: {
          id: true,
          status: true,
          scheduledDate: true,
          proposedDate: true,
          room: true,
          group: { select: { id: true, projectCode: true, titleTh: true } },
        },
        orderBy: [{ scheduledDate: "asc" }, { proposedDate: "asc" }],
        take: 4,
      }),
    ]);

    const semesterConfig = {
      semester: activeTerm?.semester || 1,
      academicYear: activeTerm?.academicYear || "2569",
      totalWeeks: primaryTrack?.totalWeeks || 18,
    };

    const defensePassPercent =
      totalGroupsCount > 0 ? Math.round((passedDefenseGroupsCount / totalGroupsCount) * 100) : 0;

    const stage1_findingAdvisor = cohortGroups.filter((g) => !g.advisorId || !g.isLocked).length;
    const stage2_pendingTk1 = cohortGroups.filter(
      (g) => g.advisorId && g.isLocked && g.topicDefense?.tk1Status !== "APPROVED" && g.topicDefense?.status !== "PASSED"
    ).length;
    const stage3_readyForDefense = cohortGroups.filter(
      (g) =>
        g.advisorId &&
        g.isLocked &&
        g.topicDefense?.tk1Status === "APPROVED" &&
        g.topicDefense?.status !== "PASSED"
    ).length;
    const stage4_inChapters = cohortGroups.filter(
      (g) => g.topicDefense?.status === "PASSED" && g.submissions.length < 5
    ).length;
    const stage5_completed = cohortGroups.filter(
      (g) => g.topicDefense?.status === "PASSED" && g.submissions.length >= 5
    ).length;

    const missingSignature = !user.savedSignatureUrl;
    const totalInstructorActions =
      tk1PendingInstructorCount + readyOrScheduledDefenseCount + tier2PendingTotalCount;

    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
              ศูนย์บริหารจัดการรายวิชาประจำสาขา ({trackWeeksSummary})
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            แดชบอร์ดอาจารย์ประจำวิชา
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ตรวจอนุมัติแบบ ทค.1 (ด่าน 2/3) • จัดตารางและลงผลสอบหัวข้อ • อนุมัติเอกสารขั้นสุดท้าย (Tier 2) เฉพาะสาขาในความรับผิดชอบ
          </p>
        </div>

        {/* Setup Readiness Strip (auto-hides once personal e-signature is saved) */}
        {missingSignature && (
          <div className="p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-indigo-950">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <div>
                <span className="font-bold">แนะนำตั้งค่าลายเซ็นส่วนตัวล่วงหน้า: </span>
                <span className="text-indigo-800">
                  ยังไม่ได้บันทึกลายเซ็นอิเล็กทรอนิกส์ส่วนตัว (ช่วยให้ลงนาม ทค.1 ได้ทันทีไม่ต้องวาดใหม่)
                </span>
              </div>
            </div>
            <Link
              href="/settings"
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition"
            >
              ตั้งค่าลายเซ็น →
            </Link>
          </div>
        )}

        {/* Top Metric Cards (4 Columns) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/defense"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-amber-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">รอตรวจ ทค.1 (ประจำวิชา 2/3)</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  tk1PendingInstructorCount > 0 ? "bg-amber-500 animate-pulse" : "bg-slate-300"
                }`}
              />
            </div>
            <div className="text-3xl font-black text-amber-600 mt-2">
              {tk1PendingInstructorCount}
            </div>
            <p className="text-xs text-slate-400 mt-1 group-hover:text-amber-700 transition flex items-center gap-1">
              <span>
                {tk1PendingInstructorCount > 0 ? "คลิกพิจารณาอนุมัติ ทค.1" : "ไม่มีคำร้อง ทค.1 ค้าง"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </p>
          </Link>

          <Link
            href="/defense"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-indigo-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">ผ่าน ทค.1 • รอจัดสอบ/ลงผล</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  readyOrScheduledDefenseCount > 0 ? "bg-indigo-600 animate-pulse" : "bg-slate-300"
                }`}
              />
            </div>
            <div className="text-3xl font-black text-indigo-600 mt-2">
              {readyOrScheduledDefenseCount}
            </div>
            <p className="text-xs text-slate-400 mt-1">กลุ่มที่ผ่าน ทค.1 ครบ 3 ท่านแล้ว</p>
          </Link>

          <Link
            href="/review/tier2"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-blue-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">รออนุมัติเอกสาร (Tier 2)</span>
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  tier2PendingTotalCount > 0 ? "bg-blue-600 animate-pulse" : "bg-slate-300"
                }`}
              />
            </div>
            <div className="text-3xl font-black text-blue-600 mt-2">{tier2PendingTotalCount}</div>
            <p className="text-xs text-slate-400 mt-1 group-hover:text-blue-600 transition flex items-center gap-1">
              <span>{tier2PendingTotalCount > 0 ? "คลิกเปิดห้องอนุมัติ" : "ไม่มีเอกสารค้าง"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </p>
          </Link>

          <Link
            href="/instructor/schedule"
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-emerald-300 hover:shadow-sm transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                ผ่านสอบหัวข้อ • ภาค {semesterConfig.semester}/{semesterConfig.academicYear}
              </span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            </div>
            <div className="text-2xl font-black text-emerald-600 mt-2">
              {passedDefenseGroupsCount}/{totalGroupsCount} กลุ่ม ({defensePassPercent}%)
            </div>
            <p className="text-[11px] text-slate-400 mt-1 group-hover:text-emerald-700">
              ตั้งค่ารอบส่ง ทค.2 ({trackWeeksSummary}) →
            </p>
          </Link>
        </div>

        {/* Cohort Stage Distribution Funnel Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                ไปป์ไลน์ความคืบหน้านักศึกษาในสาขาที่รับผิดชอบ ({trackWeeksSummary})
              </h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              นักศึกษาในสาขานี้ {totalGroupsCount} กลุ่ม • ผ่านสอบหัวข้อแล้ว {defensePassPercent}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                ระยะที่ 1
              </span>
              <strong className="text-xs font-bold text-slate-700 block mt-0.5 truncate">
                จัดกลุ่ม / รอที่ปรึกษา
              </strong>
              <div className="text-xl font-black text-slate-800 mt-1">{stage1_findingAdvisor} กลุ่ม</div>
            </div>

            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/40">
              <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wide block">
                ระยะที่ 2
              </span>
              <strong className="text-xs font-bold text-slate-700 block mt-0.5 truncate">
                ขออนุมัติ ทค.1 (3 ด่าน)
              </strong>
              <div className="text-xl font-black text-amber-600 mt-1">{stage2_pendingTk1} กลุ่ม</div>
            </div>

            <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40">
              <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wide block">
                ระยะที่ 3
              </span>
              <strong className="text-xs font-bold text-slate-700 block mt-0.5 truncate">
                ผ่าน ทค.1 • รอสอบหัวข้อ
              </strong>
              <div className="text-xl font-black text-indigo-600 mt-1">{stage3_readyForDefense} กลุ่ม</div>
            </div>

            <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/40">
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wide block">
                ระยะที่ 4
              </span>
              <strong className="text-xs font-bold text-slate-700 block mt-0.5 truncate">
                ทำเล่ม 5 บท & ทค.2
              </strong>
              <div className="text-xl font-black text-blue-600 mt-1">{stage4_inChapters} กลุ่ม</div>
            </div>

            <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 col-span-2 sm:col-span-1">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide block">
                ระยะที่ 5
              </span>
              <strong className="text-xs font-bold text-slate-700 block mt-0.5 truncate">
                ครบ 5 บท (พร้อมสอบจบ)
              </strong>
              <div className="text-xl font-black text-emerald-600 mt-1">{stage5_completed} กลุ่ม</div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Action-First Split Layout (LG 7 : 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols): Unified Instructor Action Queue */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            {totalInstructorActions > 0 ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-black text-slate-800">
                      คิวงานที่ต้องดำเนินการตอนนี้ ({totalInstructorActions} รายการ)
                    </h3>
                  </div>
                </div>

                {/* 1) Urgent TK1 Approvals (Tier 2/3) */}
                {tk1PendingInstructorCount > 0 && (
                  <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="font-bold text-amber-950 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        <span>คำร้องแบบ ทค.1 รออาจารย์ประจำวิชาลงนาม ({tk1PendingInstructorCount} กลุ่ม)</span>
                      </span>
                      <p className="text-[11px] text-amber-800">
                        กลุ่มที่อาจารย์ที่ปรึกษาตอบรับแล้ว รอท่านตรวจสอบและลงนามส่งต่อหัวหน้าแผนก (ด่าน 2/3)
                      </p>
                    </div>
                    <Link
                      href="/defense"
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 transition"
                    >
                      ลงนาม ทค.1
                    </Link>
                  </div>
                )}

                {/* 2) Defense Scheduling & Grading Queue */}
                {readyOrScheduledDefenseCount > 0 && (
                  <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="font-bold text-indigo-950 block">
                        กลุ่มที่ผ่าน ทค.1 แล้ว รอจัดสอบ / ลงผลสอบ ({readyOrScheduledDefenseCount} กลุ่ม)
                      </span>
                      <p className="text-[11px] text-indigo-800">
                        กำหนดตารางสอบ อนุญาตสอบ หรือบันทึกผลการสอบนำเสนอหัวข้อของสาขา
                      </p>
                    </div>
                    <Link
                      href="/defense"
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition"
                    >
                      จัดการคิวสอบ
                    </Link>
                  </div>
                )}

                {/* 3) Tier 2 Document Approvals */}
                {tier2Pending.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-blue-800 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        เอกสารรออนุมัติผลสมบูรณ์ Tier 2 ({tier2PendingTotalCount})
                      </span>
                      <Link
                        href="/review/tier2"
                        className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-1"
                      >
                        ดูคิวตรวจทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {tier2Pending.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className="text-[10px] font-black px-2 py-0.2 rounded bg-blue-100 text-blue-800">
                                {item.group?.projectCode || "รอรหัส"}
                              </span>
                              <span className="font-bold text-slate-800 truncate">
                                {item.task?.title || "เอกสารโครงงาน"}
                                {item.weekNumber ? ` (สัปดาห์ที่ ${item.weekNumber})` : ""}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {item.group.titleTh} • ที่ปรึกษา: {item.group.advisor?.name || "-"}
                            </p>
                          </div>

                          <Link
                            href="/review/tier2"
                            className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shrink-0 shadow-2xs"
                          >
                            พิจารณา
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-800">
                      บันทึกการอนุมัติผลสมบูรณ์ล่าสุด (Tier 2)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    เคลียร์งานค้างครบทั้งหมดแล้ว ✓
                  </span>
                </div>

                {recentlyApprovedTier2.length > 0 ? (
                  <div className="space-y-2.5">
                    {recentlyApprovedTier2.map((fb) => (
                      <div
                        key={fb.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50/70 transition flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-blue-100 text-blue-800">
                              {fb.submission?.group?.projectCode || "-"}
                            </span>
                            <span className="font-bold text-slate-800 truncate">
                              {fb.submission?.task?.title || "เอกสารโครงงาน"}
                              {fb.submission?.weekNumber
                                ? ` (สัปดาห์ที่ ${fb.submission.weekNumber})`
                                : ""}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-1 italic mb-1">
                            &ldquo;{fb.comment}&rdquo;
                          </p>
                          <span className="text-[10px] text-slate-400">
                            {new Date(fb.createdAt).toLocaleDateString("th-TH", {
                              day: "numeric",
                              month: "short",
                              year: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                            fb.action === "APPROVE"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : fb.action === "UNDO_APPROVAL"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {fb.action === "APPROVE"
                            ? "อนุมัติผลสมบูรณ์"
                            : fb.action === "UNDO_APPROVAL"
                            ? "ถอนผลอนุมัติ"
                            : "ส่งกลับแก้ไข"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-xs text-slate-400 space-y-1">
                    <p>ไม่มีงานค้างรอดำเนินการในขณะนี้</p>
                    <p className="text-[11px]">เมื่อนักศึกษาส่ง ทค.1 หรือเอกสารผ่านที่ปรึกษา คิวจะปรากฏที่นี่ทันที</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column (5 cols): Scheduled Defenses & Delinquency Radar */}
          <div className="lg:col-span-5 space-y-4">
            {/* Upcoming Defense Schedule */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    ตารางนัดสอบ / คำขอวันสอบในสาขา
                  </h4>
                </div>
                <Link href="/defense" className="text-xs text-blue-600 font-bold hover:underline">
                  ดูคิวสอบ →
                </Link>
              </div>

              {upcomingDefenses.length === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">
                  ยังไม่มีตารางนัดสอบหรือคำขอวันสอบในสาขาขณะนี้
                </div>
              ) : (
                <div className="space-y-2">
                  {upcomingDefenses.map((d) => {
                    const dt = d.scheduledDate || d.proposedDate;
                    return (
                      <Link
                        key={d.id}
                        href="/defense"
                        className="p-2.5 rounded-xl bg-blue-50/40 hover:bg-blue-50 border border-blue-100 text-xs flex items-center justify-between gap-2 transition block"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-blue-900">{d.group?.projectCode || "-"}</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white text-indigo-700 border border-indigo-200">
                              {d.status === "IN_PROGRESS"
                                ? "🎙️ กำลังสอบ"
                                : d.status === "SCHEDULED"
                                ? "อนุญาตสอบแล้ว"
                                : "ยื่นขอวันสอบ"}
                            </span>
                          </div>
                          <p className="text-slate-700 font-semibold truncate mt-0.5">
                            {d.group?.titleTh || "-"}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">ห้องสอบ: {d.room || "-"}</p>
                        </div>
                        <span className="text-[11px] font-bold text-blue-700 shrink-0 text-right">
                          {dt
                            ? new Date(dt).toLocaleString("th-TH", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "-"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* At-Risk & Delinquency Radar Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-rose-600" />
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    เรดาร์ตรวจจับกลุ่มที่ไม่มีความเคลื่อนไหว (&gt; 14 วัน)
                  </h4>
                </div>
                <Link href="/projects" className="text-xs font-bold text-indigo-600 hover:underline">
                  ดูทั้งหมด
                </Link>
              </div>

              {atRiskGroups.length === 0 ? (
                <div className="text-center py-6 px-4 bg-emerald-50/30 rounded-xl border border-emerald-100 text-xs text-slate-600 space-y-1">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-1">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <p className="font-bold text-emerald-900">ทุกกลุ่มมีความเคลื่อนไหวสม่ำเสมอ</p>
                  <p className="text-[11px] text-emerald-700">ไม่มีกลุ่มโครงงานที่นิ่งเฉยเกิน 14 วันในขณะนี้</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {atRiskGroups.map((g) => {
                    const diffDays = Math.max(
                      0,
                      Math.floor(
                        (Date.now() - new Date(g.updatedAt).getTime()) / (1000 * 60 * 60 * 24)
                      )
                    );
                    return (
                      <Link
                        key={g.id}
                        href={`/projects/${g.id}`}
                        className="p-3 rounded-xl border border-rose-100 bg-rose-50/30 hover:bg-rose-50/60 flex items-center justify-between text-xs transition group block"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-rose-100 text-rose-800">
                              {g.projectCode || "-"}
                            </span>
                            <span className="font-bold text-slate-800 truncate">{g.titleTh}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                            <span>
                              ที่ปรึกษา: <strong className="text-slate-700 font-medium">{g.advisor?.name || "-"}</strong>
                            </span>
                            <span>•</span>
                            <span className="font-bold text-rose-600">เงียบหาย {diffDays} วัน</span>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-rose-600 transition shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 4. ADMIN DASHBOARD
  // ==========================================
  if (user.role === "ADMIN") {
    const [
      studentCount,
      teacherCount,
      groupCount,
      totalSubmissionsCount,
      recentGroups,
      activeTracks,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "STUDENT" } }),
      prisma.user.count({ where: { role: { in: ["ADVISOR", "INSTRUCTOR"] } } }),
      prisma.projectGroup.count(),
      prisma.submission.count(),
      prisma.projectGroup.findMany({
        select: {
          id: true,
          projectCode: true,
          titleTh: true,
          status: true,
          isLocked: true,
          createdAt: true,
          advisor: { select: { name: true } },
          track: { select: { level: true, majorName: true } },
          _count: { select: { members: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.courseTrack.findMany({
        where: { term: { isActive: true } },
        include: {
          instructor: { select: { name: true, isDepartmentHead: true } },
          _count: { select: { groups: true } },
        },
        orderBy: [{ level: "asc" }, { code: "asc" }],
      }),
    ]);

    const isLocalDisk = isLocalStorageDriver();
    const isLocalDb = Boolean(
      process.env.DATABASE_URL?.includes("localhost") ||
        process.env.DATABASE_URL?.includes("127.0.0.1")
    );

    return (
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
            <span className="text-xs font-bold text-rose-700 uppercase tracking-wider">
              ผู้ดูแลระบบ (System Administration Center)
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
            ภาพรวมการดูแลระบบและโครงสร้างหลักสูตร
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            จัดการบัญชีผู้ใช้งาน • กำหนดอาจารย์ประจำวิชาทั้ง 5 สาขาและหัวหน้าแผนก • ตรวจสอบความพร้อมของระบบ
          </p>
        </div>

        {/* Top 4 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">นักศึกษาในระบบ</span>
              <GraduationCap className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-3xl font-black text-indigo-600 mt-2">{studentCount} คน</div>
            <Link
              href="/admin/students"
              className="text-xs text-indigo-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
            >
              จัดการรายชื่อนักศึกษา (ปวช./ปวส.) <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">อาจารย์และผู้สอน</span>
              <UserCheck className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-3xl font-black text-purple-600 mt-2">{teacherCount} ท่าน</div>
            <Link
              href="/admin/teachers"
              className="text-xs text-purple-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
            >
              จัดการอาจารย์ & หัวหน้าแผนก <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">กลุ่มโครงงานทั้งหมด</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-black text-emerald-600 mt-2">{groupCount} กลุ่ม</div>
            <Link
              href="/projects"
              className="text-xs text-emerald-600 font-bold hover:underline inline-flex items-center gap-1 mt-2"
            >
              เปิดคลังโครงงาน <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">เอกสารในระบบจัดเก็บ</span>
              <HardDrive className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-3xl font-black text-blue-600 mt-2">{totalSubmissionsCount} ไฟล์</div>
            <p className="text-xs text-slate-400 mt-2">
              {isLocalDisk ? "Local Disk Storage (uploads/)" : "Supabase Storage (submissions)"}
            </p>
          </div>
        </div>

        {/* 5 CourseTracks Overview Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-black text-slate-800">
                โครงสร้างหลักสูตรและอาจารย์ประจำวิชาทั้ง 5 สาขา (ปวช. 18 สัปดาห์ / ปวส. 15 สัปดาห์)
              </h3>
              <p className="text-xs text-slate-500">
                สามารถเปลี่ยนตัวอาจารย์ประจำวิชาแต่ละสาขา และตำแหน่งหัวหน้าแผนก ได้ที่หน้าจัดการคณาจารย์
              </p>
            </div>
            <Link
              href="/admin/teachers"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs"
            >
              <span>ตั้งค่าอาจารย์ประจำวิชา & หัวหน้าแผนก</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            {activeTracks.map((tr) => (
              <div
                key={tr.id}
                className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                    {getProgramLevelLabel(tr.level)} • {tr.totalWeeks} สัปดาห์
                  </span>
                  <span className="text-[10px] font-black text-slate-700">
                    {tr._count.groups} กลุ่ม
                  </span>
                </div>
                <h4 className="font-black text-slate-900 text-sm">{tr.majorName}</h4>
                <p className="text-[11px] text-slate-600">
                  ประจำวิชา: <strong>{tr.instructor?.name || "ยังไม่กำหนด"}</strong>
                  {tr.instructor?.isDepartmentHead ? " (หัวหน้าแผนก)" : ""}
                </p>
                <span
                  className={`text-[10px] font-semibold block ${
                    tr.isTopicDefenseOpen !== false ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  สอบหัวข้อ: {tr.isTopicDefenseOpen !== false ? "เปิดรับคำร้อง" : "ปิดรับชั่วคราว"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Main 2-Column Split Layout (LG 7 : 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols): Recent Groups */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-bold text-slate-800">
                  กลุ่มโครงงานที่สร้างล่าสุดในระบบ
                </h3>
              </div>
              <Link
                href="/projects"
                className="text-xs text-indigo-600 font-bold hover:underline flex items-center gap-1"
              >
                ดูทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recentGroups.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                ยังไม่มีข้อมูลกลุ่มโครงงานในระบบ
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentGroups.map((g) => (
                  <Link
                    key={g.id}
                    href={`/projects/${g.id}`}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition flex items-center justify-between gap-3 text-xs block"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800">
                          {g.projectCode || "รออนุมัติ"}
                        </span>
                        {g.track && (
                          <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-50 text-blue-700">
                            {getProgramLevelLabel(g.track.level)} • {g.track.majorName}
                          </span>
                        )}
                        <span className="font-bold text-slate-800 truncate">{g.titleTh}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        ที่ปรึกษา: {g.advisor?.name || "ยังไม่มี"} • สมาชิก: {g._count?.members ?? 0} คน
                      </p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                        g.isLocked
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {g.isLocked ? "มีที่ปรึกษาแล้ว" : "อยู่ระหว่างจัดกลุ่ม"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right Column (5 cols): System Health & Operations Launchpad */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    สถานะโครงสร้างระบบ (System Health)
                  </h4>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  ปกติทุกระบบ
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-indigo-600" />
                    <div>
                      <strong className="text-slate-800 block">
                        {isLocalDb ? "Local Docker PostgreSQL" : "Supabase PostgreSQL"}
                      </strong>
                      <span className="text-[10px] text-slate-400">
                        {isLocalDb ? "localhost:5433/spms_dev" : "PgBouncer Pooler (พอร์ต 6543)"}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Connected
                  </span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-blue-600" />
                    <div>
                      <strong className="text-slate-800 block">Storage Driver</strong>
                      <span className="text-[10px] text-slate-400">
                        {isLocalDisk ? "Local Disk: uploads/" : "Supabase Private Bucket: submissions"}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Active
                  </span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-600" />
                    <div>
                      <strong className="text-slate-800 block">การป้องกันสิทธิ์ & ไฟล์เอกสาร</strong>
                      <span className="text-[10px] text-slate-400">
                        Protected Route `/api/files` & Role Guards
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Enforced
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="pb-2 border-b border-slate-100">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  เมนูจัดการข้อมูลหลัก (Master Data Tools)
                </h4>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                <Link
                  href="/admin/students"
                  className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/20 text-slate-700 hover:text-indigo-700 transition flex items-center justify-between"
                >
                  <span>จัดการนักศึกษา</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>

                <Link
                  href="/admin/teachers"
                  className="p-3 rounded-xl border border-slate-200 hover:border-purple-300 hover:bg-purple-50/20 text-slate-700 hover:text-purple-700 transition flex items-center justify-between"
                >
                  <span>จัดการอาจารย์ & สาขา</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>

                <Link
                  href="/instructor/schedule"
                  className="p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/20 text-slate-700 hover:text-blue-700 transition flex items-center justify-between"
                >
                  <span>ตั้งค่ารอบ ทค.2</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>

                <Link
                  href="/dept-head/approvals"
                  className="p-3 rounded-xl border border-slate-200 hover:border-violet-300 hover:bg-violet-50/20 text-slate-700 hover:text-violet-700 transition flex items-center justify-between"
                >
                  <span>คิวอนุมัติ ทค.1</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Fallback for unassigned or invalid role
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto my-12 shadow-sm">
      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
        <Users className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-slate-800">ไม่พบบทบาทผู้ใช้งาน</h3>
      <p className="text-xs text-slate-500 mt-1 mb-5">
        บัญชีของคุณยังไม่ได้รับการกำหนดบทบาทในระบบ โปรดติดต่อผู้ดูแลระบบเพื่อตรวจสอบสิทธิ์
      </p>
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition"
      >
        กลับสู่หน้าเข้าสู่ระบบ
      </Link>
    </div>
  );
}
