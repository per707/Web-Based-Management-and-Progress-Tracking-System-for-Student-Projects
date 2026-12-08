"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import {
  isValidReviewAction,
  validateSubmissionWeekNumber,
} from "@/lib/actionGuards";
import { deleteProtectedFile } from "@/lib/fileStorage";
import { isGroupInstructor, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin, SUBMISSIONS_BUCKET, isLocalStorageDriver } from "@/lib/supabase";
import { MAX_COMMENT_LENGTH, validateTextLength } from "@/lib/textLimits";
import fs from "node:fs/promises";
import path from "node:path";

export async function submitDeliverableAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) {
    return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };
  }

  const taskId = formData.get("taskId") as string;
  const groupId = formData.get("groupId") as string;
  const weekNumberStr = formData.get("weekNumber") as string | null;
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;

  if (!groupId || !taskId) {
    return { error: "ข้อมูลกลุ่มหรือหัวข้องานไม่ถูกต้อง" };
  }

  // Fetch group (with accepted membership check) and task in parallel
  const [group, task] = await Promise.all([
    prisma.projectGroup.findUnique({
      where: { id: groupId },
      include: {
        topicDefense: true,
        track: true,
        members: {
          where: { userId: user.id, status: "ACCEPTED" },
          select: { id: true },
        },
      },
    }),
    prisma.deliverableTask.findUnique({
      where: { id: taskId },
      include: { prerequisiteTask: true },
    }),
  ]);

  if (!group || !task) {
    return { error: "ไม่พบข้อมูลกลุ่มหรือหัวข้องาน" };
  }

  // Validate group membership
  const isMember = group.members.length > 0;
  if (!isMember && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์ส่งงานในกลุ่มนี้" };
  }

  const weekCheck = validateSubmissionWeekNumber(task.code, weekNumberStr);
  if (!weekCheck.ok) {
    return { error: weekCheck.error };
  }
  const safeWeek = weekCheck.weekNumber;

  // Gate 1: Topic Defense Rule
  if (task.requiresTopicDefense && group.topicDefense?.status !== "PASSED") {
    return { error: "กลุ่มของคุณยังไม่ผ่านการสอบนำเสนอหัวข้อ (Topic Defense Gate) จึงยังไม่ได้รับสิทธิ์ส่งงานนี้" };
  }

  // Gate 2: Sequential Prerequisite Rule (บทที่ 1-5 ต้องส่งเรียงลำดับ)
  if (task.isSequentialPrerequisite && task.prerequisiteTaskId) {
    const prereqSub = await prisma.submission.findUnique({
      where: {
        groupId_taskId_weekNumber: {
          groupId,
          taskId: task.prerequisiteTaskId,
          weekNumber: 0,
        },
      },
    });
    if (!prereqSub || prereqSub.status !== "APPROVED") {
      const prereqTitle = task.prerequisiteTask?.title || "ขั้นตอนก่อนหน้า";
      return {
        error: `ต้องได้รับการอนุมัติผ่านสมบูรณ์ใน "${prereqTitle}" จากอาจารย์ประจำวิชาก่อน จึงจะส่งขั้นตอนนี้ได้`,
      };
    }
  }

  if (!file || file.size === 0) {
    return { error: "กรุณาเลือกไฟล์เอกสารที่ต้องการส่ง" };
  }

  // Check file constraints: TK2 requires .pdf only (for digital signing); others allow .pdf or .docx, max 25MB
  const allowedExtensions = safeWeek > 0 ? [".pdf"] : [".pdf", ".docx"];
  const fileExt = path.extname(file.name).toLowerCase();
  if (!allowedExtensions.includes(fileExt)) {
    return {
      error:
        safeWeek > 0
          ? "แบบ ทค.2 รองรับเฉพาะไฟล์นามสกุล .pdf เท่านั้น (เพื่อใช้ลงนามอิเล็กทรอนิกส์บนระบบ)"
          : "อนุญาตเฉพาะไฟล์นามสกุล .pdf หรือ .docx เท่านั้น",
    };
  }

  const maxBytes = 25 * 1024 * 1024; // 25 MB
  if (file.size > maxBytes) {
    return { error: "ขนาดไฟล์ต้องไม่เกิน 25 MB" };
  }

  // Inspect Magic Bytes to prevent MIME-type spoofing (e.g. renaming .exe/.sh to .pdf)
  const arrayBuffer = await file.arrayBuffer();
  const fileBuffer = Buffer.from(arrayBuffer);
  const headerBytes = fileBuffer.subarray(0, 4);

  if (fileExt === ".pdf") {
    // PDF Magic Bytes: %PDF (% = 0x25, P = 0x50, D = 0x44, F = 0x46)
    const isPdf =
      headerBytes[0] === 0x25 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x44 &&
      headerBytes[3] === 0x46;
    if (!isPdf) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบ PDF ที่ถูกต้อง (MIME-Type Mismatch)" };
    }
  } else if (fileExt === ".docx") {
    // DOCX (Zip archive) Magic Bytes: PK\x03\x04 (P = 0x50, K = 0x4B, 0x03, 0x04)
    const isDocx =
      headerBytes[0] === 0x50 &&
      headerBytes[1] === 0x4b &&
      headerBytes[2] === 0x03 &&
      headerBytes[3] === 0x04;
    if (!isDocx) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบ Word (.docx) ที่ถูกต้อง (MIME-Type Mismatch)" };
    }
  }

  let matchedScheduleId: string | null = null;

  // Gate 3: For TK2 weekly submissions (weekNumber > 0), verify schedule date range for this group's Track!
  if (safeWeek > 0) {
    if (!group.trackId || !group.track) {
      return { error: "ไม่พบข้อมูลระดับชั้น/สาขางาน (CourseTrack) ของกลุ่มนี้" };
    }
    if (safeWeek > group.track.totalWeeks) {
      return {
        error: `ระดับ${group.track.level === "PVS" ? "ปวส." : "ปวช."} มีกำหนดส่ง ทค.2 ทั้งหมด ${group.track.totalWeeks} สัปดาห์เท่านั้น`,
      };
    }
    const schedule = await prisma.weeklyTk2Schedule.findUnique({
      where: {
        trackId_weekNumber: {
          trackId: group.trackId,
          weekNumber: safeWeek,
        },
      },
      select: { id: true, startDate: true },
    });
    if (!schedule) {
      return { error: `ไม่พบตารางกำหนดการของสัปดาห์ที่ ${safeWeek}` };
    }
    const now = new Date();
    if (now < new Date(schedule.startDate)) {
      return {
        error: `ยังไม่ถึงกำหนดเวลาส่งรายงานของสัปดาห์ที่ ${safeWeek} (จะเปิดให้ส่งวันที่ ${new Date(schedule.startDate).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })})`,
      };
    }
    matchedScheduleId = schedule.id;
  }

  // Pre-check existing submission before heavy file upload I/O
  const existing = await prisma.submission.findUnique({
    where: {
      groupId_taskId_weekNumber: {
        groupId,
        taskId,
        weekNumber: safeWeek,
      },
    },
    select: { status: true },
  });

  if (existing) {
    if (existing.status === "APPROVED") {
      return { error: "งานนี้ได้รับการอนุมัติผ่านสมบูรณ์แล้ว ไม่สามารถส่งไฟล์ทับได้" };
    }
    if (existing.status === "SUBMITTED_TIER1") {
      return {
        error: "งานนี้อยู่ในคิวรออาจารย์ที่ปรึกษาพิจารณา หากต้องการเปลี่ยนไฟล์ใหม่ กรุณากดยกเลิกการส่งก่อน",
      };
    }
    if (existing.status === "SUBMITTED_TIER2") {
      return {
        error: "งานนี้ผ่านการพิจารณาจากอาจารย์ที่ปรึกษาแล้ว และกำลังรออาจารย์ประจำวิชาอนุมัติ ไม่สามารถส่งไฟล์ทับได้",
      };
    }
  }

  // Generate unique filename so storage never overwrites an approved/in-review file before FOR UPDATE lock
  const safeGroup = groupId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeTask = taskId.replace(/[^a-zA-Z0-9_-]/g, "");
  const weekSuffix = safeWeek > 0 ? `_w${safeWeek}` : "";
  const uniqueTag = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const storedFileName = `submission_${safeGroup}_${safeTask}${weekSuffix}_${uniqueTag}${fileExt}`;

  // 1. Store file via configured driver ("local" for fast offline dev, "supabase" for production)
  if (isLocalStorageDriver()) {
    const uploadDir = path.join(process.cwd(), "uploads");
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), fileBuffer);
    } catch (err) {
      console.error("Local disk storage write error:", err);
      return { error: "เกิดข้อผิดพลาดในการบันทึกไฟล์ในเครื่อง (Local Storage)" };
    }
  } else {
    // Upload file directly to Supabase Cloud Storage (Private Bucket)
    let uploadMimeType = file.type || "application/octet-stream";
    if (fileExt === ".pdf") {
      uploadMimeType = "application/pdf";
    } else if (fileExt === ".docx") {
      uploadMimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }

    const { error: storageError } = await supabaseAdmin.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(storedFileName, fileBuffer, {
        contentType: uploadMimeType,
        upsert: true,
      });

    if (storageError) {
      console.error("Supabase Storage upload error:", storageError);
      return { error: `เกิดข้อผิดพลาดในการอัปโหลดไฟล์ไปยัง Supabase Cloud Storage: ${storageError.message}` };
    }

    // (Optional Local Mirror) Write locally for dev fallback
    try {
      const uploadDir = path.join(process.cwd(), "uploads");
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), fileBuffer);
    } catch {
      // Local write failure should not block cloud submission
    }
  }

  // Protected API route URL (authenticated & authorized only)
  const protectedFilePath = `/api/files/${storedFileName}`;

  // Lock submission row & upsert atomically to prevent concurrent overwrites or mid-review races
  const now = new Date();
  let txSubmit:
    | {
        error: string;
      }
    | {
        success: true;
        nextStatus: string;
        previousFilePath: string | null;
        previousSignedBackupUrl: string | null;
      };

  try {
    txSubmit = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          firstSubmittedAt: Date | null;
          filePath: string | null;
          signedBackupUrl: string | null;
        }>
      >`
        SELECT id, status, "firstSubmittedAt", "filePath", "signedBackupUrl" FROM "Submission"
        WHERE "groupId" = ${groupId} AND "taskId" = ${taskId} AND "weekNumber" = ${safeWeek}
        FOR UPDATE
      `;
      const locked = lockedRows[0];
      if (locked) {
        if (locked.status === "APPROVED") {
          return { error: "งานนี้ได้รับการอนุมัติผ่านสมบูรณ์แล้ว ไม่สามารถส่งไฟล์ทับได้" };
        }
        if (locked.status === "SUBMITTED_TIER1") {
          return {
            error: "งานนี้อยู่ในคิวรออาจารย์ที่ปรึกษาพิจารณา หากต้องการเปลี่ยนไฟล์ใหม่ กรุณากดยกเลิกการส่งก่อน",
          };
        }
        if (locked.status === "SUBMITTED_TIER2") {
          return {
            error: "งานนี้ผ่านการพิจารณาจากอาจารย์ที่ปรึกษาแล้ว และกำลังรออาจารย์ประจำวิชาอนุมัติ ไม่สามารถส่งไฟล์ทับได้",
          };
        }
      }

      // If advisor (Tier 1) already approved and instructor (Tier 2) requested changes,
      // resubmit directly to Tier 2 instructor without restarting at Tier 1.
      const nextStatus =
        locked?.status === "CHANGES_REQUESTED_TIER2"
          ? "SUBMITTED_TIER2"
          : "SUBMITTED_TIER1";

      await tx.submission.upsert({
        where: {
          groupId_taskId_weekNumber: {
            groupId,
            taskId,
            weekNumber: safeWeek,
          },
        },
        update: {
          weeklyScheduleId: matchedScheduleId,
          filePath: protectedFilePath,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || "application/octet-stream",
          submittedById: user.id,
          submittedAt: now,
          ...(locked?.firstSubmittedAt ? {} : { firstSubmittedAt: now }),
          status: nextStatus,
        },
        create: {
          groupId,
          taskId,
          weekNumber: safeWeek,
          weeklyScheduleId: matchedScheduleId,
          filePath: protectedFilePath,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || "application/octet-stream",
          submittedById: user.id,
          firstSubmittedAt: now,
          submittedAt: now,
          status: nextStatus,
        },
      });

      return {
        success: true,
        nextStatus,
        previousFilePath: locked?.filePath || null,
        previousSignedBackupUrl: locked?.signedBackupUrl || null,
      };
    });
  } catch (err) {
    await deleteProtectedFile(protectedFilePath);
    throw err;
  }

  if ("error" in txSubmit) {
    await deleteProtectedFile(protectedFilePath);
    return txSubmit;
  }

  // Delete superseded file only after commit succeeds (preserve signedBackupUrl if any)
  if (
    txSubmit.previousFilePath &&
    txSubmit.previousFilePath !== protectedFilePath &&
    txSubmit.previousFilePath !== txSubmit.previousSignedBackupUrl
  ) {
    await deleteProtectedFile(txSubmit.previousFilePath);
  }

  // Teachers rely on live sidebar queue badges (SUBMITTED_TIER1 count) rather than bell notifications

  revalidatePath("/", "layout");
  return { success: true };
}

export async function unsubmitDeliverableAction(submissionId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const txResult = await prisma.$transaction(async (tx) => {
    const submission = await tx.submission.findUnique({
      where: { id: submissionId },
      include: {
        group: {
          include: { members: true },
        },
      },
    });

    if (!submission) return { error: "ไม่พบข้อมูลการส่งงาน" };

    const isMember = submission.group.members.some(
      (m) => m.userId === user.id && m.status === "ACCEPTED"
    );
    if (!isMember && user.role !== "ADMIN") {
      return { error: "เฉพาะสมาชิกในกลุ่มเท่านั้นที่สามารถยกเลิกการส่งได้" };
    }

    // Allowed to unsubmit while waiting at Tier 1 OR after direct Tier 2 resubmission (before Tier 2 reviews again)
    if (submission.status === "SUBMITTED_TIER1") {
      const updated = await tx.submission.updateMany({
        where: { id: submissionId, status: "SUBMITTED_TIER1" },
        data: { status: "DRAFT" },
      });
      if (updated.count === 0) {
        return {
          error: "ไม่สามารถยกเลิกการส่งได้ เนื่องจากอาจารย์ได้พิจารณาเอกสารไปแล้ว",
        };
      }
      return { success: true, revertedStatus: "DRAFT" as const };
    }

    if (submission.status === "SUBMITTED_TIER2") {
      const hasTier2Revision = await tx.feedback.findFirst({
        where: {
          submissionId,
          reviewerTier: 2,
          action: "REQUEST_CHANGES",
        },
        select: { id: true },
      });

      if (!hasTier2Revision) {
        return {
          error: "ไม่สามารถยกเลิกการส่งได้ เนื่องจากอาจารย์ที่ปรึกษาได้พิจารณาเห็นชอบและส่งต่อให้อาจารย์ประจำวิชาแล้ว",
        };
      }

      const updated = await tx.submission.updateMany({
        where: { id: submissionId, status: "SUBMITTED_TIER2" },
        data: { status: "CHANGES_REQUESTED_TIER2" },
      });
      if (updated.count === 0) {
        return {
          error: "ไม่สามารถยกเลิกการส่งได้ เนื่องจากอาจารย์ประจำวิชาได้พิจารณาเอกสารไปแล้ว",
        };
      }
      return { success: true, revertedStatus: "CHANGES_REQUESTED_TIER2" as const };
    }

    return {
      error: "สามารถยกเลิกการส่งได้เฉพาะงานที่กำลังรออาจารย์พิจารณาเท่านั้น",
    };
  });

  if (txResult.error) return txResult;

  revalidatePath("/", "layout");
  return { success: true, revertedStatus: txResult.revertedStatus };
}

export async function reviewSubmissionAction(params: {
  submissionId: string;
  action: "APPROVE" | "REQUEST_CHANGES";
  comment?: string;
}) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const { submissionId, action, comment } = params;
  if (!isValidReviewAction(action)) {
    return { error: "รูปแบบคำสั่งการตรวจไม่ถูกต้อง" };
  }

  const trimmedComment = comment?.trim() || "";
  const commentErr = validateTextLength(trimmedComment, MAX_COMMENT_LENGTH, "ข้อความข้อเสนอแนะ");
  if (commentErr) {
    return { error: commentErr };
  }

  const finalComment =
    trimmedComment ||
    (action === "APPROVE" ? "ผ่านการอนุมัติตามเกณฑ์มาตรฐาน" : "");

  if (action === "REQUEST_CHANGES" && !trimmedComment) {
    return { error: "กรุณาระบุข้อเสนอแนะหรือจุดที่ต้องปรับปรุงแก้ไขสำหรับนักศึกษา" };
  }

  // Atomic Review Transaction: prevents concurrent unsubmit or duplicate reviews
  const txResult = await prisma.$transaction(async (tx) => {
    const submission = await tx.submission.findUnique({
      where: { id: submissionId },
      include: {
        group: {
          include: {
            members: { where: { status: "ACCEPTED" } },
            track: true,
          },
        },
        task: true,
      },
    });

    if (!submission) return { error: "ไม่พบงานที่ต้องการตรวจ" };

    if (user.role === "ADMIN") {
      return { error: "ผู้ดูแลระบบ (Admin) ไม่มีสิทธิ์ตรวจหรือจัดการชิ้นงานของนักศึกษา" };
    }

    // Determine reviewer tier & permission
    let tier = 1;
    if (submission.status === "SUBMITTED_TIER1") {
      tier = 1;
      const isAdvisor = submission.group.advisorId === user.id;
      if (!isAdvisor) {
        return { error: "เฉพาะอาจารย์ที่ปรึกษาประจำกลุ่มเท่านั้นที่มีสิทธิ์พิจารณาในขั้นตอนนี้" };
      }
    } else if (submission.status === "SUBMITTED_TIER2") {
      tier = 2;
      if (user.role !== "INSTRUCTOR") {
        return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์พิจารณาอนุมัติขั้นสุดท้าย" };
      }
      if (!isGroupInstructor(user, submission.group)) {
        return { error: "ท่านไม่ใช่อาจารย์ประจำวิชาของระดับ/สาขางานกลุ่มนี้" };
      }
    } else {
      return { error: "งานนี้ไม่ได้อยู่ในสถานะรอตรวจ (อาจถูกยกเลิกการส่งไปแล้ว)" };
    }

    // Calculate new status
    let newStatus = submission.status;
    if (tier === 1) {
      if (action === "APPROVE") {
        newStatus = "SUBMITTED_TIER2"; // Forward to Course Instructor
      } else {
        newStatus = "CHANGES_REQUESTED_TIER1"; // Return to student with notes
      }
    } else {
      // tier === 2
      if (action === "APPROVE") {
        newStatus = "APPROVED"; // Final approval, unlocks next chapter!
      } else {
        newStatus = "CHANGES_REQUESTED_TIER2"; // Return to student, will loop back to Tier 1 on resubmit
      }
    }

    // Update submission status atomically (guard against concurrent review/unsubmit)
    const expectedStatus = tier === 1 ? "SUBMITTED_TIER1" : "SUBMITTED_TIER2";
    const updated = await tx.submission.updateMany({
      where: { id: submissionId, status: expectedStatus },
      data: { status: newStatus },
    });
    if (updated.count === 0) {
      return {
        error: "งานนี้ถูกตรวจหรือยกเลิกการส่งไปแล้ว กรุณารีเฟรชหน้าจอ",
      };
    }

    // Record Feedback only after winning the atomic status transition
    await tx.feedback.create({
      data: {
        submissionId,
        reviewerId: user.id,
        reviewerTier: tier,
        action,
        comment: finalComment,
      },
    });

    return { success: true, submission, tier, newStatus };
  });

  if (txResult.error || !txResult.submission) {
    return { error: txResult.error || "เกิดข้อผิดพลาดในการตรวจงาน" };
  }

  const { submission, tier } = txResult;

  // Send notifications to group members
  const taskTitle = submission.task?.title || "ชิ้นงาน";

  let notifTitle = "";
  let notifMsg = "";

  if (tier === 1) {
    if (action === "APPROVE") {
      notifTitle = `ที่ปรึกษาเห็นชอบเอกสาร: ${taskTitle}`;
      notifMsg = `อาจารย์ที่ปรึกษา (${user.name}) ได้พิจารณาเห็นชอบแล้ว เอกสารถูกส่งต่อให้อาจารย์ประจำวิชาพิจารณาอนุมัติ`;
    } else {
      notifTitle = `ที่ปรึกษาแจ้งปรับปรุงแก้ไข: ${taskTitle} ⚠️`;
      notifMsg = `อาจารย์ที่ปรึกษา (${user.name}) ส่งกลับให้แก้ไข: "${finalComment.slice(0, 80)}"`;
    }
  } else {
    if (action === "APPROVE") {
      notifTitle = `อนุมัติผลสมบูรณ์: ${taskTitle} 🎉`;
      notifMsg = `อาจารย์ประจำวิชา (${user.name}) อนุมัติผลสมบูรณ์แล้ว ปลดล็อกขั้นตอนถัดไปเรียบร้อย`;
    } else {
      notifTitle = `ประจำวิชาแจ้งปรับปรุงแก้ไข: ${taskTitle} ⚠️`;
      notifMsg = `อาจารย์ประจำวิชา (${user.name}) ส่งกลับให้แก้ไข: "${finalComment.slice(0, 80)}" (เมื่อส่งแก้ไขแล้วระบบจะส่งตรงกลับไปยังอาจารย์ประจำวิชา)`;
    }
  }

  // Create notifications for group members (Students only; teachers use live sidebar queue badges)
  if (submission.group?.members?.length > 0) {
    const taskLink =
      submission.weekNumber > 0
        ? "/tk2"
        : submission.task?.code?.startsWith("APP_")
        ? `/appendix/${submission.task.code}`
        : `/chapters/${submission.task?.code}`;

    await prisma.notification.createMany({
      data: submission.group.members.map((m: any) => ({
        userId: m.userId,
        title: notifTitle,
        message: notifMsg,
        link: taskLink,
      })),
    });
  }

  revalidatePath("/", "layout");
  return { success: true };
}
