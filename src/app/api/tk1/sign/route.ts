import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { validatePlacementsPayload } from "@/lib/actionGuards";
import { isDepartmentHeadUser, isGroupInstructor, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  deleteProtectedFile,
  isPdfBuffer,
  isPngBuffer,
  readProtectedFileBuffer,
  saveProtectedBuffer,
} from "@/lib/fileStorage";
import { PlacementItem } from "@/lib/pdf-signing";
import { applyPlacementsToPdfBuffer } from "@/lib/pdfSignerServer";
import { MAX_COMMENT_LENGTH, validateTextLength } from "@/lib/textLimits";

const MAX_SIGNATURE_BYTES = 5 * 1024 * 1024;

type SignStage =
  | "ADVISOR_ACCEPT"
  | "INSTRUCTOR_APPROVE"
  | "DEPT_HEAD_APPROVE";

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const groupId = ((formData.get("groupId") as string) || "").trim();
    const stage = ((formData.get("stage") as string) || "").trim() as SignStage;
    const placementsRaw = (formData.get("placements") as string) || "[]";
    const comment = ((formData.get("comment") as string) || "").trim();
    const saveAsPersonalSignature = formData.get("saveSignature") === "true";
    const isPreview = formData.get("preview") === "true";
    const signatureEntry = formData.get("signature");
    const signatureFile = signatureEntry instanceof File ? signatureEntry : null;

    if (
      !groupId ||
      !["ADVISOR_ACCEPT", "INSTRUCTOR_APPROVE", "DEPT_HEAD_APPROVE"].includes(stage)
    ) {
      return NextResponse.json({ error: "ข้อมูลขั้นตอนการลงนามไม่ถูกต้อง" }, { status: 400 });
    }

    const commentErr = validateTextLength(comment, MAX_COMMENT_LENGTH, "ข้อความความเห็น");
    if (commentErr) {
      return NextResponse.json({ error: commentErr }, { status: 400 });
    }

    const group = await prisma.projectGroup.findUnique({
      where: { id: groupId },
      include: {
        members: { where: { status: "ACCEPTED" } },
        track: true,
        topicDefense: true,
      },
    });

    if (!group) {
      return NextResponse.json({ error: "ไม่พบข้อมูลกลุ่มโครงงาน" }, { status: 404 });
    }

    // Strict Server-Side Role, Ownership & State Guards
    if (stage === "ADVISOR_ACCEPT") {
      if (group.advisorId !== user.id && !isSuperAdmin(user)) {
        return NextResponse.json(
          { error: "เฉพาะอาจารย์ที่ปรึกษาที่ได้รับการร้องขอเท่านั้นที่มีสิทธิ์ลงนามขั้นตอนนี้" },
          { status: 403 }
        );
      }
      if (!isSuperAdmin(user) && (group.isLocked || group.status !== "PENDING_ADVISOR")) {
        return NextResponse.json(
          { error: "คำขอนี้ถูกดำเนินการไปแล้ว หรือสถานะกลุ่มมีการเปลี่ยนแปลง" },
          { status: 409 }
        );
      }
    } else if (stage === "INSTRUCTOR_APPROVE") {
      if (!isGroupInstructor(user, group) && !isSuperAdmin(user)) {
        return NextResponse.json(
          { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์ลงนามขั้นตอนนี้" },
          { status: 403 }
        );
      }
      if (!isSuperAdmin(user) && group.topicDefense?.tk1Status !== "PENDING_INSTRUCTOR") {
        return NextResponse.json(
          { error: "คำร้อง ทค.1 นี้ไม่ได้อยู่ในคิวรออาจารย์ประจำวิชาพิจารณา (อาจถูกยกเลิกหรือลงนามไปแล้ว)" },
          { status: 409 }
        );
      }
    } else if (stage === "DEPT_HEAD_APPROVE") {
      if (!isDepartmentHeadUser(user) && !isSuperAdmin(user)) {
        return NextResponse.json(
          { error: "เฉพาะหัวหน้าแผนกวิชาหรือผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลงนามขั้นตอนนี้" },
          { status: 403 }
        );
      }
      if (!isSuperAdmin(user) && group.topicDefense?.tk1Status !== "PENDING_DEPT_HEAD") {
        return NextResponse.json(
          { error: "คำร้อง ทค.1 นี้ไม่ได้อยู่ในคิวรอหัวหน้าแผนกพิจารณา (อาจถูกยกเลิกหรือลงนามไปแล้ว)" },
          { status: 409 }
        );
      }
    }

    // Parse & validate placements
    let placements: PlacementItem[] = [];
    try {
      const parsed: unknown = JSON.parse(placementsRaw);
      const checked = validatePlacementsPayload(parsed);
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400 });
      }
      placements = checked.placements as unknown as PlacementItem[];
    } catch {
      return NextResponse.json({ error: "รูปแบบตำแหน่งลายเซ็นไม่ถูกต้อง" }, { status: 400 });
    }

    // Read the group's authoritative current TK1 PDF directly from server storage
    const currentTk1Url = group.topicDefense?.tk1FileUrl || null;
    const previousBackupUrl = group.topicDefense?.tk1SignedBackupUrl || null;
    if (!currentTk1Url) {
      return NextResponse.json(
        { error: "ไม่พบไฟล์ PDF แบบ ทค.1 ของกลุ่มนี้ในระบบ" },
        { status: 400 }
      );
    }

    const pdfBuffer = await readProtectedFileBuffer(currentTk1Url);
    if (!pdfBuffer || !isPdfBuffer(pdfBuffer)) {
      return NextResponse.json(
        { error: "ไฟล์เอกสาร ทค.1 ปัจจุบันไม่ใช่ไฟล์ PDF ที่สมบูรณ์ ไม่สามารถประทับลายเซ็นได้" },
        { status: 400 }
      );
    }

    // Resolve signature PNG bytes (uploaded now OR user's saved personal signature)
    let signatureBytes: Uint8Array | null = null;
    if (signatureFile && signatureFile.size > 0) {
      if (signatureFile.size > MAX_SIGNATURE_BYTES) {
        return NextResponse.json({ error: "ขนาดไฟล์ลายเซ็นต้องไม่เกิน 5 MB" }, { status: 400 });
      }
      signatureBytes = new Uint8Array(await signatureFile.arrayBuffer());
      if (!isPngBuffer(signatureBytes)) {
        return NextResponse.json({ error: "ไฟล์ลายเซ็นต้องเป็นไฟล์ PNG ที่ถูกต้อง" }, { status: 400 });
      }
    } else if (placements.some((p) => p.kind === "SIGNATURE") && user.savedSignatureUrl) {
      const savedBuf = await readProtectedFileBuffer(user.savedSignatureUrl);
      if (savedBuf && isPngBuffer(savedBuf)) {
        signatureBytes = new Uint8Array(savedBuf);
      }
    }

    if (placements.some((p) => p.kind === "SIGNATURE") && !signatureBytes) {
      return NextResponse.json(
        { error: "กรุณาวาดหรืออัปโหลดรูปลายเซ็น PNG ก่อนประทับลงเอกสาร" },
        { status: 400 }
      );
    }

    // Stamp placements onto the authoritative PDF
    const signedPdfBytes = await applyPlacementsToPdfBuffer({
      pdfBytes: new Uint8Array(pdfBuffer),
      signatureBytes,
      placements,
    });

    // Preview mode: return stamped PDF bytes immediately WITHOUT saving files or mutating DB
    if (isPreview) {
      return new NextResponse(Buffer.from(signedPdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="tk1_preview.pdf"',
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }

    // Optionally save personal signature for reuse on future groups
    if (saveAsPersonalSignature && signatureBytes) {
      const savedSig = await saveProtectedBuffer({
        buffer: signatureBytes,
        prefix: `sig_${user.id}`,
        extension: ".png",
        contentType: "image/png",
      });
      if (!("error" in savedSig)) {
        const oldSig = user.savedSignatureUrl;
        await prisma.user.update({
          where: { id: user.id },
          data: { savedSignatureUrl: savedSig.filePath },
        });
        if (oldSig && oldSig !== savedSig.filePath) {
          await deleteProtectedFile(oldSig);
        }
      }
    }

    // Save signed PDF with fresh timestamped filename (cache-busting)
    const savedPdf = await saveProtectedBuffer({
      buffer: signedPdfBytes,
      prefix: `tk1_${groupId}`,
      extension: ".pdf",
      contentType: "application/pdf",
    });

    if ("error" in savedPdf) {
      return NextResponse.json({ error: savedPdf.error }, { status: 500 });
    }

    const now = new Date();
    const nextDefenseStatus = "WAITING_EXPERT";
    const superAdmin = isSuperAdmin(user);

    // Update DB atomically with state guards to prevent TOCTOU races & duplicate signs
    if (stage === "ADVISOR_ACCEPT") {
      const txResult = await prisma.$transaction(async (tx) => {
        const updatedGroup = await tx.projectGroup.updateMany({
          where: {
            id: groupId,
            ...(superAdmin
              ? {}
              : { advisorId: user.id, isLocked: false, status: "PENDING_ADVISOR" }),
          },
          data: {
            status: "ADVISOR_ACCEPTED",
            isLocked: true,
          },
        });
        if (updatedGroup.count === 0) {
          return { conflict: true };
        }

        await tx.topicDefense.upsert({
          where: { groupId },
          create: {
            groupId,
            status: "WAITING_TK1",
            tk1Status: "NOT_SUBMITTED",
            tk1FileUrl: savedPdf.filePath,
            tk1SignedBackupUrl: savedPdf.filePath,
            tk1FileName: group.topicDefense?.tk1FileName || `TK1_${group.projectCode || groupId}.pdf`,
          },
          update: {
            status: "WAITING_TK1",
            tk1Status: "NOT_SUBMITTED",
            tk1FileUrl: savedPdf.filePath,
            tk1SignedBackupUrl: savedPdf.filePath,
          },
        });

        await tx.groupMember.deleteMany({
          where: { groupId, status: "PENDING" },
        });

        return { conflict: false };
      });

      if (txResult.conflict) {
        await deleteProtectedFile(savedPdf.filePath);
        return NextResponse.json(
          { error: "คำขอนี้ถูกดำเนินการไปแล้ว หรือสถานะกลุ่มมีการเปลี่ยนแปลง กรุณารีเฟรชหน้าจอ" },
          { status: 409 }
        );
      }

      if (group.members.length > 0) {
        await prisma.notification.createMany({
          data: group.members.map((m) => ({
            userId: m.userId,
            title: "อาจารย์ที่ปรึกษาตอบรับและลงนาม ทค.1 แล้ว (1/3) 🎉",
            message: `${user.name} ได้ตอบรับเป็นที่ปรึกษาและลงนามในไฟล์ ทค.1 เรียบร้อยแล้ว กรุณาตรวจสอบเอกสารและกดยื่นคำร้อง ทค.1 ให้อาจารย์ประจำวิชาพิจารณา (ด่าน 2/3)`,
            link: "/defense",
          })),
        });
      }
    } else if (stage === "INSTRUCTOR_APPROVE") {
      const updated = await prisma.topicDefense.updateMany({
        where: {
          groupId,
          ...(superAdmin ? {} : { tk1Status: "PENDING_INSTRUCTOR" }),
        },
        data: {
          tk1FileUrl: savedPdf.filePath,
          tk1SignedBackupUrl: savedPdf.filePath,
          tk1Status: "INSTRUCTOR_APPROVED",
          tk1InstructorApprovedAt: now,
          tk1InstructorApprovedById: user.id,
          tk1InstructorComment: comment || "ลงนามอนุมัติหัวข้อ (อาจารย์ประจำวิชา)",
          status: "WAITING_TK1",
        },
      });
      if (updated.count === 0) {
        await deleteProtectedFile(savedPdf.filePath);
        return NextResponse.json(
          { error: "คำร้อง ทค.1 ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" },
          { status: 409 }
        );
      }

      if (group.members.length > 0) {
        await prisma.notification.createMany({
          data: group.members.map((m) => ({
            userId: m.userId,
            title: "อาจารย์ประจำวิชาลงนามอนุมัติ ทค.1 แล้ว (2/3) ✓",
            message: `${user.name} ลงนามในแบบ ทค.1 เรียบร้อยแล้ว กรุณาตรวจสอบเอกสารที่ลงนามแล้วและกดส่งต่อให้หัวหน้าแผนกวิชาลงนาม (ด่าน 3/3)`,
            link: "/defense",
          })),
        });
      }
    } else if (stage === "DEPT_HEAD_APPROVE") {
      const updated = await prisma.topicDefense.updateMany({
        where: {
          groupId,
          ...(superAdmin ? {} : { tk1Status: "PENDING_DEPT_HEAD" }),
        },
        data: {
          tk1FileUrl: savedPdf.filePath,
          tk1SignedBackupUrl: savedPdf.filePath,
          tk1Status: "APPROVED",
          tk1DeptHeadApprovedAt: now,
          tk1DeptHeadApprovedById: user.id,
          tk1DeptHeadComment: comment || "ลงนามอนุมัติหัวข้อ (หัวหน้าแผนกวิชา)",
          status: nextDefenseStatus,
        },
      });
      if (updated.count === 0) {
        await deleteProtectedFile(savedPdf.filePath);
        return NextResponse.json(
          { error: "คำร้อง ทค.1 ถูกยกเลิกหรือดำเนินการไปแล้ว กรุณารีเฟรชหน้าจอ" },
          { status: 409 }
        );
      }

      if (group.members.length > 0) {
        await prisma.notification.createMany({
          data: group.members.map((m) => ({
            userId: m.userId,
            title: "หัวหน้าแผนกวิชาลงนามอนุมัติ ทค.1 ครบ 3/3 แล้ว 🎉",
            message: `${user.name} ได้ลงนามอนุมัติในแบบ ทค.1 เรียบร้อยแล้ว สามารถดาวน์โหลดเอกสารฉบับลงนามและดำเนินการสอบหัวข้อได้ทันที`,
            link: "/defense",
          })),
        });
      }
    }

    // Delete superseded PDF files so storage keeps at most 1 current file + 1 rolling signed backup per group
    if (currentTk1Url && currentTk1Url !== savedPdf.filePath) {
      await deleteProtectedFile(currentTk1Url);
    }
    if (
      previousBackupUrl &&
      previousBackupUrl !== savedPdf.filePath &&
      previousBackupUrl !== currentTk1Url
    ) {
      await deleteProtectedFile(previousBackupUrl);
    }

    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      tk1FileUrl: savedPdf.filePath,
    });
  } catch (error) {
    console.error("Error signing TK1 PDF:", error);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดระหว่างประทับลายเซ็นลงเอกสาร ทค.1" },
      { status: 500 }
    );
  }
}
