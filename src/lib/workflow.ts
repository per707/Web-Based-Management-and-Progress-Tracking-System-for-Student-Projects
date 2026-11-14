import { DeliverableTask, ProjectGroup, Submission, TopicDefense } from "@prisma/client";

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
        label: "ล็อก (ยังไม่ปลดล็อก)",
        colorClass: "bg-gray-100 text-gray-600 border-gray-200",
        dotColorClass: "bg-gray-400",
      };
    case "DRAFT":
      return {
        label: "แบบร่าง / ยังไม่ส่ง",
        colorClass: "bg-slate-100 text-slate-700 border-slate-200",
        dotColorClass: "bg-slate-400",
      };
    case "SUBMITTED_TIER1":
      return {
        label: "รอตรวจด่าน 1 (ที่ปรึกษา)",
        colorClass: "bg-amber-50 text-amber-700 border-amber-200",
        dotColorClass: "bg-amber-500",
      };
    case "CHANGES_REQUESTED_TIER1":
      return {
        label: "สั่งแก้ไขโดยที่ปรึกษา (ด่าน 1)",
        colorClass: "bg-rose-50 text-rose-700 border-rose-200",
        dotColorClass: "bg-rose-500",
      };
    case "SUBMITTED_TIER2":
      return {
        label: "รอตรวจด่าน 2 (อาจารย์ประจำวิชา)",
        colorClass: "bg-blue-50 text-blue-700 border-blue-200",
        dotColorClass: "bg-blue-500",
      };
    case "CHANGES_REQUESTED_TIER2":
      return {
        label: "สั่งแก้ไขโดยอาจารย์ประจำวิชา (ด่าน 2)",
        colorClass: "bg-purple-50 text-purple-700 border-purple-200",
        dotColorClass: "bg-purple-500",
      };
    case "APPROVED":
      return {
        label: "ผ่านสมบูรณ์",
        colorClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dotColorClass: "bg-emerald-500",
      };
    case "MISSED":
      return {
        label: "ขาดส่ง (เลยกำหนด)",
        colorClass: "bg-red-50 text-red-700 border-red-200",
        dotColorClass: "bg-red-500",
      };
    default:
      return {
        label: status,
        colorClass: "bg-gray-50 text-gray-700 border-gray-200",
        dotColorClass: "bg-gray-400",
      };
  }
}

export function evaluateTaskAvailability(params: {
  task: DeliverableTask & { prerequisiteTask?: DeliverableTask | null };
  group: (ProjectGroup & { topicDefense?: TopicDefense | null }) | null;
  allSubmissions: Submission[];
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
      reason: "ต้องผ่านการสอบนำเสนอหัวข้อ (Topic Defense) ก่อน",
      status: "LOCKED",
      ...getStatusBadge("LOCKED"),
    };
  }

  // 2. Sequential prerequisite check
  if (task.isSequentialPrerequisite && task.prerequisiteTaskId) {
    const prereqSubmission = allSubmissions.find(
      (s) => s.taskId === task.prerequisiteTaskId && s.groupId === group.id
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
