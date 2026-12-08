"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { isValidReviewAction } from "@/lib/actionGuards";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { deleteProtectedFile, saveProtectedUpload } from "@/lib/fileStorage";
import {
  MAX_COMMENT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_SLOT_LABEL_LENGTH,
  MAX_TITLE_LENGTH,
  validateTextLength,
} from "@/lib/textLimits";

export type AssignmentInputType = "PDF" | "IMAGE" | "LINK";

export interface AssignmentSlotDraft {
  id?: string;
  label: string;
  inputType: AssignmentInputType;
  isRequired: boolean;
}

function parseBangkokDateTime(raw?: string | null): { date: Date | null; error?: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { date: null };
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T23:59:59+07:00`
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed}+07:00`
    : trimmed;
  const dt = new Date(normalized);
  if (Number.isNaN(dt.getTime())) {
    return { date: null, error: "รูปแบบวันและเวลาครบกำหนดไม่ถูกต้อง" };
  }
  return { date: dt };
}

function normalizeHttpUrl(raw?: string | null): { value: string | null; error?: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { value: null };
  if (trimmed.length > 1000) {
    return { value: null, error: "ลิงก์ยาวเกินกำหนด (สูงสุด 1,000 ตัวอักษร)" };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { value: null, error: "ลิงก์ต้องขึ้นต้นด้วย https:// หรือ http:// เท่านั้น" };
    }
    return { value: parsed.toString() };
  } catch {
    return { value: null, error: "รูปแบบลิงก์ URL ไม่ถูกต้อง (กรุณาขึ้นต้นด้วย https:// หรือ http://)" };
  }
}

function parseSlotsJson(raw: string): { slots: AssignmentSlotDraft[]; error?: string } {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { slots: [], error: "กรุณากำหนดช่องส่งงานอย่างน้อย 1 ช่อง" };
    }
    if (parsed.length > 15) {
      return { slots: [], error: "กำหนดช่องส่งงานได้สูงสุด 15 ช่องต่อหัวข้อ" };
    }

    const slots: AssignmentSlotDraft[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") {
        return { slots: [], error: "ข้อมูลช่องส่งงานไม่ถูกต้อง" };
      }
      const rec = item as Record<string, unknown>;
      const label = typeof rec.label === "string" ? rec.label.trim() : "";
      const inputType = typeof rec.inputType === "string" ? rec.inputType.trim() : "";
      const isRequired = rec.isRequired !== false;
      const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : undefined;

      if (!label) {
        return { slots: [], error: "กรุณาระบุชื่อช่องส่งงานให้ครบทุกช่อง" };
      }
      const labelErr = validateTextLength(label, MAX_SLOT_LABEL_LENGTH, "ชื่อช่องส่งงาน");
      if (labelErr) {
        return { slots: [], error: labelErr };
      }
      if (!["PDF", "IMAGE", "LINK"].includes(inputType)) {
        return { slots: [], error: "ประเภทช่องส่งงานไม่ถูกต้อง (รองรับเฉพาะ PDF, รูปภาพ หรือลิงก์)" };
      }

      slots.push({
        id,
        label,
        inputType: inputType as AssignmentInputType,
        isRequired,
      });
    }
    return { slots };
  } catch {
    return { slots: [], error: "รูปแบบข้อมูลช่องส่งงานไม่ถูกต้อง" };
  }
}

export async function createCourseAssignmentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  if (user.role !== "INSTRUCTOR" && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาหรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์สร้างหัวข้อสอบย่อย" };
  }

  const trackId = ((formData.get("trackId") as string) || "").trim();
  const title = ((formData.get("title") as string) || "").trim();
  const description = ((formData.get("description") as string) || "").trim() || null;
  const dueDateRaw = (formData.get("dueDate") as string) || "";
  const slotsRaw = (formData.get("slots") as string) || "[]";

  if (!trackId || !title) {
    return { error: "กรุณาระบุสาขาวิชาและชื่อหัวข้อสอบย่อย" };
  }

  const titleErr = validateTextLength(title, MAX_TITLE_LENGTH, "ชื่อหัวข้อสอบย่อย");
  if (titleErr) return { error: titleErr };
  const descErr = validateTextLength(description, MAX_DESCRIPTION_LENGTH, "คำอธิบายเพิ่มเติม");
  if (descErr) return { error: descErr };

  const dueParsed = parseBangkokDateTime(dueDateRaw);
  if (dueParsed.error) {
    return { error: dueParsed.error };
  }

  const slotsParsed = parseSlotsJson(slotsRaw);
  if (slotsParsed.error) {
    return { error: slotsParsed.error };
  }

  const track = await prisma.courseTrack.findUnique({
    where: { id: trackId },
    select: { id: true, instructorId: true },
  });
  if (!track) {
    return { error: "ไม่พบข้อมูลสาขางานที่ระบุ" };
  }
  if (!isSuperAdmin(user) && track.instructorId !== user.id) {
    return { error: "คุณไม่มีสิทธิ์สร้างหัวข้อสอบย่อยในสาขาวิชาที่ไม่ได้รับผิดชอบ" };
  }

  const created = await prisma.$transaction(async (tx) => {
    const assignment = await tx.courseAssignment.create({
      data: {
        trackId,
        createdById: user.id,
        title,
        description,
        dueDate: dueParsed.date,
        slots: {
          create: slotsParsed.slots.map((s, idx) => ({
            sequence: idx + 1,
            label: s.label,
            inputType: s.inputType,
            isRequired: s.isRequired,
          })),
        },
      },
      select: { id: true },
    });
    return assignment;
  });

  // Notify students in eligible (topic-defense passed) groups of this track
  const eligibleMembers = await prisma.groupMember.findMany({
    where: {
      status: "ACCEPTED",
      group: {
        trackId,
        topicDefense: { status: "PASSED" },
      },
    },
    select: { userId: true },
  });

  if (eligibleMembers.length > 0) {
    await prisma.notification.createMany({
      data: eligibleMembers.map((m) => ({
        userId: m.userId,
        title: `มีหัวข้อสอบย่อยใหม่: ${title}`,
        message: "อาจารย์ประจำวิชาได้มอบหมายหัวข้อสอบย่อยใหม่ สามารถเข้าไปตรวจสอบรายละเอียดและส่งงานได้ทันที",
        link: `/assignments/${created.id}`,
      })),
    });
  }

  revalidatePath("/", "layout");
  revalidatePath("/assignments");
  return { success: true, assignmentId: created.id };
}

export async function updateCourseAssignmentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  if (user.role !== "INSTRUCTOR" && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาหรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์แก้ไขหัวข้อสอบย่อย" };
  }

  const assignmentId = ((formData.get("assignmentId") as string) || "").trim();
  const title = ((formData.get("title") as string) || "").trim();
  const description = ((formData.get("description") as string) || "").trim() || null;
  const dueDateRaw = (formData.get("dueDate") as string) || "";
  const slotsRaw = (formData.get("slots") as string) || "[]";

  if (!assignmentId || !title) {
    return { error: "กรุณาระบุข้อมูลหัวข้อสอบย่อยให้ครบถ้วน" };
  }

  const titleErr = validateTextLength(title, MAX_TITLE_LENGTH, "ชื่อหัวข้อสอบย่อย");
  if (titleErr) return { error: titleErr };
  const descErr = validateTextLength(description, MAX_DESCRIPTION_LENGTH, "คำอธิบายเพิ่มเติม");
  if (descErr) return { error: descErr };

  const dueParsed = parseBangkokDateTime(dueDateRaw);
  if (dueParsed.error) {
    return { error: dueParsed.error };
  }

  const slotsParsed = parseSlotsJson(slotsRaw);
  if (slotsParsed.error) {
    return { error: slotsParsed.error };
  }

  const existing = await prisma.courseAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      track: { select: { instructorId: true } },
      slots: {
        include: {
          items: { select: { filePath: true } },
        },
      },
    },
  });

  if (!existing) {
    return { error: "ไม่พบข้อมูลหัวข้อสอบย่อย" };
  }

  if (!isSuperAdmin(user) && existing.track.instructorId !== user.id) {
    return { error: "คุณไม่มีสิทธิ์แก้ไขหัวข้อสอบย่อยของสาขานี้" };
  }

  const keptSlotIds = new Set(
    slotsParsed.slots.map((s) => s.id).filter((id): id is string => Boolean(id))
  );
  const removedSlots = existing.slots.filter((s) => !keptSlotIds.has(s.id));
  const existingById = new Map(existing.slots.map((s) => [s.id, s]));
  const typeChangedSlots = slotsParsed.slots
    .filter((s) => {
      if (!s.id) return false;
      const prev = existingById.get(s.id);
      return Boolean(prev && prev.inputType !== s.inputType);
    })
    .map((s) => existingById.get(s.id as string)!);

  const filesToDelete = [...removedSlots, ...typeChangedSlots]
    .flatMap((s) => s.items.map((item) => item.filePath))
    .filter((fp): fp is string => Boolean(fp));

  await prisma.$transaction(async (tx) => {
    await tx.courseAssignment.update({
      where: { id: assignmentId },
      data: {
        title,
        description,
        dueDate: dueParsed.date,
      },
    });

    if (removedSlots.length > 0) {
      await tx.assignmentSlot.deleteMany({
        where: {
          assignmentId,
          id: { in: removedSlots.map((s) => s.id) },
        },
      });
    }

    if (typeChangedSlots.length > 0) {
      await tx.assignmentSlotItem.deleteMany({
        where: {
          slotId: { in: typeChangedSlots.map((s) => s.id) },
        },
      });
    }

    for (let idx = 0; idx < slotsParsed.slots.length; idx++) {
      const slot = slotsParsed.slots[idx];
      if (slot.id && existing.slots.some((s) => s.id === slot.id)) {
        await tx.assignmentSlot.update({
          where: { id: slot.id },
          data: {
            sequence: idx + 1,
            label: slot.label,
            inputType: slot.inputType,
            isRequired: slot.isRequired,
          },
        });
      } else {
        await tx.assignmentSlot.create({
          data: {
            assignmentId,
            sequence: idx + 1,
            label: slot.label,
            inputType: slot.inputType,
            isRequired: slot.isRequired,
          },
        });
      }
    }
  });

  for (const fp of filesToDelete) {
    await deleteProtectedFile(fp);
  }

  revalidatePath("/", "layout");
  revalidatePath("/assignments");
  revalidatePath(`/assignments/${assignmentId}`);
  return { success: true };
}

export async function deleteCourseAssignmentAction(assignmentId: string) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  if (user.role !== "INSTRUCTOR" && !isSuperAdmin(user)) {
    return { error: "เฉพาะอาจารย์ประจำวิชาหรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลบหัวข้อสอบย่อย" };
  }

  const assignment = await prisma.courseAssignment.findUnique({
    where: { id: assignmentId },
    include: {
      track: { select: { instructorId: true } },
      submissions: {
        include: {
          items: { select: { filePath: true } },
        },
      },
    },
  });

  if (!assignment) {
    return { error: "ไม่พบข้อมูลหัวข้อสอบย่อย" };
  }
  if (!isSuperAdmin(user) && assignment.track.instructorId !== user.id) {
    return { error: "คุณไม่มีสิทธิ์ลบหัวข้อสอบย่อยของสาขานี้" };
  }

  const filesToDelete = assignment.submissions
    .flatMap((s) => s.items.map((item) => item.filePath))
    .filter((fp): fp is string => Boolean(fp));

  await prisma.courseAssignment.delete({
    where: { id: assignmentId },
  });

  for (const fp of filesToDelete) {
    await deleteProtectedFile(fp);
  }

  revalidatePath("/", "layout");
  revalidatePath("/assignments");
  return { success: true };
}

export async function submitAssignmentAction(formData: FormData) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  const assignmentId = ((formData.get("assignmentId") as string) || "").trim();
  const groupId = ((formData.get("groupId") as string) || "").trim();

  if (!assignmentId || !groupId) {
    return { error: "ข้อมูลหัวข้อสอบย่อยหรือกลุ่มโครงงานไม่ถูกต้อง" };
  }

  const [assignment, group] = await Promise.all([
    prisma.courseAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        slots: { orderBy: { sequence: "asc" } },
      },
    }),
    prisma.projectGroup.findUnique({
      where: { id: groupId },
      include: {
        topicDefense: { select: { status: true } },
        members: {
          where: { userId: user.id, status: "ACCEPTED" },
          select: { id: true },
        },
      },
    }),
  ]);

  if (!assignment || !group) {
    return { error: "ไม่พบข้อมูลหัวข้อสอบย่อยหรือกลุ่มโครงงาน" };
  }

  if (group.members.length === 0 && !isSuperAdmin(user)) {
    return { error: "คุณไม่มีสิทธิ์ส่งงานในกลุ่มโครงงานนี้" };
  }

  if (group.trackId !== assignment.trackId) {
    return { error: "หัวข้อสอบย่อยนี้ไม่ได้อยู่ในสาขาวิชาของกลุ่มคุณ" };
  }

  if (group.topicDefense?.status !== "PASSED") {
    return { error: "ต้องผ่านการสอบนำเสนอหัวข้อ (ทค.1) สมบูรณ์ก่อน จึงจะส่งงานสอบย่อยได้" };
  }

  const existingPrecheck = await prisma.assignmentSubmission.findUnique({
    where: {
      assignmentId_groupId: {
        assignmentId,
        groupId,
      },
    },
    select: {
      status: true,
      items: { select: { slotId: true, filePath: true } },
    },
  });

  if (existingPrecheck?.status === "APPROVED") {
    return { error: "งานนี้ได้รับการอนุมัติผ่านแล้ว ไม่สามารถส่งทับได้" };
  }

  const precheckItemsBySlot = new Map(
    (existingPrecheck?.items || []).map((item) => [item.slotId, item])
  );

  type UploadedSlotFile = {
    filePath: string;
    fileName: string;
    fileSize: number;
    fileType: string;
  };
  type PendingSlotAction = {
    slot: (typeof assignment.slots)[number];
    linkUrl: string | null;
    clearFlag: boolean;
    uploaded: UploadedSlotFile | null;
  };
  type PreparedSlotPayload = {
    slotId: string;
    filePath: string | null;
    fileName: string | null;
    fileSize: number | null;
    fileType: string | null;
    linkUrl: string | null;
  };

  const pendingActions: PendingSlotAction[] = [];
  const newlyUploadedFiles: string[] = [];

  for (const slot of assignment.slots) {
    const precheckItem = precheckItemsBySlot.get(slot.id);

    if (slot.inputType === "LINK") {
      const rawUrl = (formData.get(`link_${slot.id}`) as string) || "";
      const parsed = normalizeHttpUrl(rawUrl);
      if (parsed.error) {
        for (const fp of newlyUploadedFiles) {
          await deleteProtectedFile(fp);
        }
        return { error: `ช่อง "${slot.label}": ${parsed.error}` };
      }
      if (slot.isRequired && !parsed.value) {
        for (const fp of newlyUploadedFiles) {
          await deleteProtectedFile(fp);
        }
        return { error: `กรุณากรอกลิงก์ในช่อง "${slot.label}"` };
      }
      pendingActions.push({
        slot,
        linkUrl: parsed.value,
        clearFlag: false,
        uploaded: null,
      });
    } else {
      const fileEntry = formData.get(`file_${slot.id}`);
      const file = fileEntry instanceof File ? fileEntry : null;
      const clearFlag = formData.get(`clear_${slot.id}`) === "1";

      if (file && file.size > 0) {
        const saved = await saveProtectedUpload({
          file,
          prefix: `asg_${assignmentId}_${groupId}_${slot.id}`,
          pdfOnly: slot.inputType === "PDF",
          imageOnly: slot.inputType === "IMAGE",
        });
        if ("error" in saved) {
          for (const fp of newlyUploadedFiles) {
            await deleteProtectedFile(fp);
          }
          return { error: `ช่อง "${slot.label}": ${saved.error}` };
        }
        newlyUploadedFiles.push(saved.filePath);
        pendingActions.push({
          slot,
          linkUrl: null,
          clearFlag: false,
          uploaded: saved,
        });
      } else {
        if (slot.isRequired && (clearFlag || !precheckItem?.filePath)) {
          for (const fp of newlyUploadedFiles) {
            await deleteProtectedFile(fp);
          }
          return {
            error: `กรุณาแนบ${slot.inputType === "PDF" ? "ไฟล์ PDF" : "ไฟล์รูปภาพ"}ในช่อง "${slot.label}"`,
          };
        }
        pendingActions.push({
          slot,
          linkUrl: null,
          clearFlag,
          uploaded: null,
        });
      }
    }
  }

  let txResult: { error: string } | { success: true; filesToDeleteAfterCommit: string[] };
  try {
    txResult = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT id, status FROM "AssignmentSubmission"
        WHERE "assignmentId" = ${assignmentId} AND "groupId" = ${groupId}
        FOR UPDATE
      `;
      if (lockedRows[0]?.status === "APPROVED") {
        return { error: "งานนี้ได้รับการอนุมัติผ่านแล้ว ไม่สามารถส่งทับได้" };
      }

      const lockedExisting = lockedRows[0]
        ? await tx.assignmentSubmission.findUnique({
            where: { id: lockedRows[0].id },
            include: { items: true },
          })
        : null;
      const lockedItemsBySlot = new Map(
        (lockedExisting?.items || []).map((item) => [item.slotId, item])
      );

      const preparedPayloads: PreparedSlotPayload[] = [];
      const filesToDeleteAfterCommit: string[] = [];

      for (const act of pendingActions) {
        const { slot, linkUrl, clearFlag, uploaded } = act;
        const prevItem = lockedItemsBySlot.get(slot.id);

        if (slot.inputType === "LINK") {
          if (linkUrl) {
            preparedPayloads.push({
              slotId: slot.id,
              filePath: null,
              fileName: null,
              fileSize: null,
              fileType: null,
              linkUrl,
            });
          }
          continue;
        }

        if (uploaded) {
          if (prevItem?.filePath && prevItem.filePath !== uploaded.filePath) {
            filesToDeleteAfterCommit.push(prevItem.filePath);
          }
          preparedPayloads.push({
            slotId: slot.id,
            filePath: uploaded.filePath,
            fileName: uploaded.fileName,
            fileSize: uploaded.fileSize,
            fileType: uploaded.fileType,
            linkUrl: null,
          });
        } else if (!clearFlag && prevItem?.filePath) {
          preparedPayloads.push({
            slotId: slot.id,
            filePath: prevItem.filePath,
            fileName: prevItem.fileName,
            fileSize: prevItem.fileSize,
            fileType: prevItem.fileType,
            linkUrl: null,
          });
        } else {
          if (slot.isRequired) {
            return {
              error: `กรุณาแนบ${slot.inputType === "PDF" ? "ไฟล์ PDF" : "ไฟล์รูปภาพ"}ในช่อง "${slot.label}"`,
            };
          }
          if (clearFlag && prevItem?.filePath) {
            filesToDeleteAfterCommit.push(prevItem.filePath);
          }
        }
      }

      const sub = await tx.assignmentSubmission.upsert({
        where: {
          assignmentId_groupId: {
            assignmentId,
            groupId,
          },
        },
        create: {
          assignmentId,
          groupId,
          status: "SUBMITTED",
          submittedById: user.id,
          submittedAt: new Date(),
        },
        update: {
          status: "SUBMITTED",
          submittedById: user.id,
          submittedAt: new Date(),
        },
        select: { id: true },
      });

      await tx.assignmentSlotItem.deleteMany({
        where: { submissionId: sub.id },
      });

      if (preparedPayloads.length > 0) {
        await tx.assignmentSlotItem.createMany({
          data: preparedPayloads.map((p) => ({
            submissionId: sub.id,
            slotId: p.slotId,
            filePath: p.filePath,
            fileName: p.fileName,
            fileSize: p.fileSize,
            fileType: p.fileType,
            linkUrl: p.linkUrl,
          })),
        });
      }

      return { success: true, filesToDeleteAfterCommit };
    });
  } catch (err) {
    for (const fp of newlyUploadedFiles) {
      await deleteProtectedFile(fp);
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") {
      return {
        error: "หัวข้อหรือช่องส่งงานมีการเปลี่ยนแปลงโดยอาจารย์ประจำวิชา กรุณารีเฟรชหน้าจอแล้วลองใหม่",
      };
    }
    throw err;
  }

  if ("error" in txResult) {
    for (const fp of newlyUploadedFiles) {
      await deleteProtectedFile(fp);
    }
    return txResult;
  }

  for (const fp of txResult.filesToDeleteAfterCommit) {
    await deleteProtectedFile(fp);
  }

  revalidatePath("/", "layout");
  revalidatePath("/assignments");
  revalidatePath(`/assignments/${assignmentId}`);
  return { success: true };
}

export async function reviewAssignmentSubmissionAction(params: {
  submissionId: string;
  action: "APPROVE" | "REQUEST_CHANGES";
  comment?: string;
}) {
  const user = await getSessionUser();
  if (!user) return { error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" };

  if (user.role === "ADMIN") {
    return { error: "ผู้ดูแลระบบไม่มีสิทธิ์ตรวจชิ้นงานของนักศึกษา" };
  }

  if (user.role !== "INSTRUCTOR") {
    return { error: "เฉพาะอาจารย์ประจำวิชาเท่านั้นที่มีสิทธิ์ตรวจงานสอบย่อย" };
  }

  if (!isValidReviewAction(params.action)) {
    return { error: "รูปแบบคำสั่งการตรวจไม่ถูกต้อง" };
  }

  const trimmedComment = (params.comment || "").trim();
  const commentErr = validateTextLength(trimmedComment, MAX_COMMENT_LENGTH, "ข้อความข้อเสนอแนะ");
  if (commentErr) {
    return { error: commentErr };
  }
  if (params.action === "REQUEST_CHANGES" && !trimmedComment) {
    return { error: "กรุณาระบุสิ่งที่ต้องปรับปรุงแก้ไขก่อนส่งกลับให้นักศึกษา" };
  }

  const submission = await prisma.assignmentSubmission.findUnique({
    where: { id: params.submissionId },
    include: {
      assignment: {
        select: {
          id: true,
          title: true,
          track: { select: { instructorId: true } },
        },
      },
      group: {
        include: {
          members: {
            where: { status: "ACCEPTED" },
            select: { userId: true },
          },
        },
      },
    },
  });

  if (!submission) {
    return { error: "ไม่พบข้อมูลการส่งงานสอบย่อยนี้" };
  }

  if (submission.assignment.track.instructorId !== user.id) {
    return { error: "ท่านไม่ใช่อาจารย์ประจำวิชาของสาขาที่รับผิดชอบงานนี้" };
  }

  const nextStatus = params.action === "APPROVE" ? "APPROVED" : "CHANGES_REQUESTED";
  const finalComment =
    trimmedComment ||
    (params.action === "APPROVE" ? "ตรวจผ่านตามเกณฑ์ที่กำหนด" : "");

  const updated = await prisma.assignmentSubmission.updateMany({
    where: {
      id: params.submissionId,
      status: "SUBMITTED",
    },
    data: {
      status: nextStatus,
      reviewedById: user.id,
      reviewedAt: new Date(),
      reviewComment: finalComment,
    },
  });

  if (updated.count === 0) {
    return { error: "งานนี้ถูกตรวจไปแล้ว หรือยังไม่มีการส่งงานเข้ามาใหม่" };
  }

  if (submission.group.members.length > 0) {
    await prisma.notification.createMany({
      data: submission.group.members.map((m) => ({
        userId: m.userId,
        title:
          params.action === "APPROVE"
            ? `ผ่านสอบย่อย: ${submission.assignment.title}`
            : `แจ้งแก้ไขสอบย่อย: ${submission.assignment.title}`,
        message:
          params.action === "APPROVE"
            ? `${user.name} ตรวจรับรองงานสอบย่อย "${submission.assignment.title}" ผ่านเรียบร้อยแล้ว`
            : `${user.name} แจ้งแก้ไขงานสอบย่อย: "${finalComment.slice(0, 90)}"`,
        link: `/assignments/${submission.assignment.id}`,
      })),
    });
  }

  revalidatePath("/", "layout");
  revalidatePath("/assignments");
  revalidatePath(`/assignments/${submission.assignment.id}`);
  return { success: true };
}
