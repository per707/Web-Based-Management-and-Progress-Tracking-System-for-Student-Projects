import { DeliverableTask, ProjectGroup, TopicDefense } from "@prisma/client";

export type TaskStatusInfo = {
  isUnlocked: boolean;
  reason?: string;
  status: string; // "LOCKED" | "DRAFT" | "SUBMITTED_TIER1" | "CHANGES_REQUESTED_TIER1" | "SUBMITTED_TIER2" | "CHANGES_REQUESTED_TIER2" | "APPROVED" | "MISSED";
  label: string;
  colorClass: string;
  dotColorClass: string;
};

export function getStatusBadge(status: string): { label: string; colorClass: string; dotColorClass: string } {
  switch (status) {
    case "LOCKED":
      return {
        label: "ยังไม่ปลดล็อก",
        colorClass: "bg-status-neutral-bg text-status-neutral-fg border-transparent",
        dotColorClass: "bg-status-neutral-dot",
      };
    case "DRAFT":
      return {
        label: "แบบร่าง / ยังไม่ส่ง",
        colorClass: "bg-status-neutral-bg text-status-neutral-fg border-transparent",
        dotColorClass: "bg-status-neutral-dot",
      };
    case "SUBMITTED_TIER1":
      return {
        label: "รออาจารย์ที่ปรึกษาพิจารณา",
        colorClass: "bg-status-warning-bg text-status-warning-fg border-transparent",
        dotColorClass: "bg-status-warning-dot",
      };
    case "CHANGES_REQUESTED_TIER1":
      return {
        label: "ส่งกลับแก้ไขโดยที่ปรึกษา",
        colorClass: "bg-status-danger-bg text-status-danger-fg border-transparent",
        dotColorClass: "bg-status-danger-dot",
      };
    case "SUBMITTED_TIER2":
      return {
        label: "รออาจารย์ประจำวิชาอนุมัติ",
        colorClass: "bg-status-info-bg text-status-info-fg border-transparent",
        dotColorClass: "bg-status-info-dot",
      };
    case "CHANGES_REQUESTED_TIER2":
      return {
        label: "ส่งกลับแก้ไขโดยประจำวิชา",
        colorClass: "bg-status-danger-bg text-status-danger-fg border-transparent",
        dotColorClass: "bg-status-danger-dot",
      };
    case "APPROVED":
      return {
        label: "ผ่านสมบูรณ์",
        colorClass: "bg-status-success-bg text-status-success-fg border-transparent",
        dotColorClass: "bg-status-success-dot",
      };
    case "MISSED":
      return {
        label: "ขาดส่ง",
        colorClass: "bg-status-danger-bg text-status-danger-fg border-transparent",
        dotColorClass: "bg-status-danger-dot",
      };
    default:
      return {
        label: status,
        colorClass: "bg-status-neutral-bg text-status-neutral-fg border-transparent",
        dotColorClass: "bg-status-neutral-dot",
      };
  }
}

export function evaluateTaskAvailability(params: {
  task: DeliverableTask & { prerequisiteTask?: DeliverableTask | null };
  group: (ProjectGroup & { topicDefense?: TopicDefense | null }) | null;
  allSubmissions: Array<{
    taskId: string;
    groupId: string;
    weekNumber?: number | null;
    status: string;
  }>;
}): TaskStatusInfo {
  const { task, group, allSubmissions } = params;

  if (!group) {
    return {
      isUnlocked: false,
      reason: "ต้องจัดตั้งกลุ่มและมีที่ปรึกษาก่อน",
      status: "LOCKED",
      ...getStatusBadge("LOCKED"),
    };
  }

  // 1. Topic defense gate
  if (task.requiresTopicDefense && group.topicDefense?.status !== "PASSED") {
    return {
      isUnlocked: false,
      reason: "ต้องผ่านการสอบนำเสนอหัวข้อก่อน",
      status: "LOCKED",
      ...getStatusBadge("LOCKED"),
    };
  }

  // 2. Sequential prerequisite check
  if (task.isSequentialPrerequisite && task.prerequisiteTaskId) {
    const prereqSubmission = allSubmissions.find(
      (s) =>
        s.taskId === task.prerequisiteTaskId &&
        s.groupId === group.id &&
        (s.weekNumber ?? 0) === 0
    );

    if (!prereqSubmission || prereqSubmission.status !== "APPROVED") {
      const prereqName = task.prerequisiteTask?.title || "ขั้นตอนก่อนหน้า";
      return {
        isUnlocked: false,
        reason: `ต้องได้รับการอนุมัติผ่านสมบูรณ์ใน "${prereqName}" ก่อน`,
        status: "LOCKED",
        ...getStatusBadge("LOCKED"),
      };
    }
  }

  // Find existing submission for this task
  const currentSubmission = allSubmissions.find(
    (s) => s.taskId === task.id && s.groupId === group.id && s.weekNumber === 0
  );

  const status = currentSubmission?.status || "DRAFT";
  return {
    isUnlocked: true,
    status,
    ...getStatusBadge(status),
  };
}
