import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { validatePlacementsPayload } from "@/lib/actionGuards";
import { isGroupInstructor } from "@/lib/permissions";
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
const MAX_TK2_SIGNED_PDF_BYTES = 25 * 1024 * 1024;

type Tk2SignStage = "TK2_ADVISOR_SIGN" | "TK2_INSTRUCTOR_SIGN";

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" }, { status: 401 });
  }

  if (user.role === "ADMIN") {
    return NextResponse.json(
      { error: "ผู้ดูแลระบบไม่มีสิทธิ์ลงนามตรวจชิ้นงานของนักศึกษา" },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const submissionId = ((formData.get("submissionId") as string) || "").trim();
    const stage = ((formData.get("stage") as string) || "").trim() as Tk2SignStage;
    const placementsRaw = (formData.get("placements") as string) || "[]";
    const comment = ((formData.get("comment") as string) || "").trim();
    const saveAsPersonalSignature = formData.get("saveSignature") === "true";
    const isPreview = formData.get("preview") === "true";
    const isLate = formData.get("isLate") === "true";
    const signatureEntry = formData.get("signature");
    const signatureFile = signatureEntry instanceof File ? signatureEntry : null;

    if (
      !submissionId ||
      !["TK2_ADVISOR_SIGN", "TK2_INSTRUCTOR_SIGN"].includes(stage)
    ) {
      return NextResponse.json({ error: "ข้อมูลขั้นตอนการลงนาม ทค.2 ไม่ถูกต้อง" }, { status: 400 });
    }

    const commentErr = validateTextLength(comment, MAX_COMMENT_LENGTH, "ข้อความความเห็น");
    if (commentErr) {
      return NextResponse.json({ error: commentErr }, { status: 400 });
    }

    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      include: {
        task: { select: { code: true, title: true } },
        group: {
          include: {
            members: { where: { status: "ACCEPTED" } },
            track: { select: { instructorId: true } },
          },
        },
      },
    });

    if (!submission || submission.task.code !== "TK2" || submission.weekNumber <= 0) {
      return NextResponse.json({ error: "ไม่พบข้อมูลส่งงาน ทค.2 ที่ต้องการลงนาม" }, { status: 404 });
    }

    // Strict Server-Side Role, Ownership & State Guards
    const expectedStatus = stage === "TK2_ADVISOR_SIGN" ? "SUBMITTED_TIER1" : "SUBMITTED_TIER2";
    if (stage === "TK2_ADVISOR_SIGN") {
      if (submission.group.advisorId !== user.id) {
        return NextResponse.json(
          { error: "เฉพาะอาจารย์ที่ปรึกษาประจำกลุ่มเท่านั้นที่มีสิทธิ์ลงนามในขั้นตอนนี้" },
          { status: 403 }
        );
      }
    } else {
      if (user.role !== "INSTRUCTOR" || !isGroupInstructor(user, submission.group)) {
        return NextResponse.json(
          { error: "เฉพาะอาจารย์ประจำวิชาของสาขานี้เท่านั้นที่มีสิทธิ์ลงนามอนุมัติขั้นสุดท้าย" },
          { status: 403 }
        );
      }
    }

    if (submission.status !== expectedStatus) {
      return NextResponse.json(
        { error: "เอกสารนี้ไม่ได้อยู่ในสถานะรอตรวจ หรือถูกดำเนินการไปแล้ว" },
        { status: 409 }
      );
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

    const currentFilePath = submission.filePath;
    const previousBackupUrl = submission.signedBackupUrl;
    if (!currentFilePath) {
      return NextResponse.json(
        { error: "ไม่พบไฟล์ PDF แบบ ทค.2 ของสัปดาห์นี้ในระบบ" },
        { status: 400 }
      );
    }

    const pdfBuffer = await readProtectedFileBuffer(currentFilePath);
    if (!pdfBuffer || !isPdfBuffer(pdfBuffer)) {
      return NextResponse.json(
        { error: "ไฟล์เอกสาร ทค.2 นี้ไม่ใช่ไฟล์ PDF ที่สมบูรณ์ ไม่สามารถประทับลายเซ็นได้ (กรุณาส่งกลับให้นักศึกษาอัปโหลดเป็น .pdf)" },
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

    if (signedPdfBytes.length > MAX_TK2_SIGNED_PDF_BYTES) {
      return NextResponse.json(
        { error: "ไฟล์ PDF หลังประทับลายเซ็นมีขนาดเกิน 25 MB กรุณาลดขนาดไฟล์ต้นฉบับก่อนส่งใหม่" },
        { status: 400 }
      );
    }

    if (isPreview) {
      return new NextResponse(Buffer.from(signedPdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="tk2_preview.pdf"',
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }

    // Optionally save personal signature for reuse on future documents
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
      prefix: `tk2_${submission.groupId}_w${submission.weekNumber}`,
      extension: ".pdf",
      contentType: "application/pdf",
    });

    if ("error" in savedPdf) {
      return NextResponse.json({ error: savedPdf.error }, { status: 500 });
    }

    const nextStatus = stage === "TK2_ADVISOR_SIGN" ? "SUBMITTED_TIER2" : "APPROVED";
    const reviewerTier = stage === "TK2_ADVISOR_SIGN" ? 1 : 2;
    const finalComment =
      comment ||
      (stage === "TK2_ADVISOR_SIGN"
        ? "ที่ปรึกษาลงนามเห็นชอบ ทค.2 และส่งต่ออาจารย์ประจำวิชา"
        : isLate
        ? "อาจารย์ประจำวิชาลงนามอนุมัติ ทค.2 (บันทึกว่าส่งล่าช้า)"
        : "อาจารย์ประจำวิชาลงนามอนุมัติ ทค.2 ผ่านสมบูรณ์");

    const txResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.submission.updateMany({
        where: { id: submissionId, status: expectedStatus },
        data: {
          filePath: savedPdf.filePath,
          fileName: submission.fileName?.toLowerCase().endsWith(".pdf")
            ? submission.fileName
            : `TK2_W${submission.weekNumber}.pdf`,
          fileSize: signedPdfBytes.length,
          fileType: "application/pdf",
          signedBackupUrl: savedPdf.filePath,
          status: nextStatus,
          ...(stage === "TK2_INSTRUCTOR_SIGN" ? { isLate } : {}),
        },
      });
      if (updated.count === 0) {
        return { conflict: true };
      }

      await tx.feedback.create({
        data: {
          submissionId,
          reviewerId: user.id,
          reviewerTier,
          action: "APPROVE",
          comment: finalComment,
        },
      });

      return { conflict: false };
    });

    if (txResult.conflict) {
      await deleteProtectedFile(savedPdf.filePath);
      return NextResponse.json(
        { error: "งานนี้ถูกตรวจหรือยกเลิกการส่งไปแล้ว กรุณารีเฟรชหน้าจอ" },
        { status: 409 }
      );
    }

    // Remove superseded PDF files so storage stays lean
    if (currentFilePath && currentFilePath !== savedPdf.filePath) {
      await deleteProtectedFile(currentFilePath);
    }
    if (
      previousBackupUrl &&
      previousBackupUrl !== savedPdf.filePath &&
      previousBackupUrl !== currentFilePath
    ) {
      await deleteProtectedFile(previousBackupUrl);
    }

    if (submission.group.members.length > 0) {
      const notifTitle =
        stage === "TK2_ADVISOR_SIGN"
          ? `ที่ปรึกษาลงนาม ทค.2 สัปดาห์ที่ ${submission.weekNumber} แล้ว`
          : `อนุมัติ ทค.2 สัปดาห์ที่ ${submission.weekNumber} ครบสมบูรณ์แล้ว`;
      const notifMsg =
        stage === "TK2_ADVISOR_SIGN"
          ? `${user.name} ได้ลงนามเห็นชอบ ทค.2 สัปดาห์ที่ ${submission.weekNumber} แล้ว เอกสารถูกส่งต่อให้อาจารย์ประจำวิชาพิจารณา`
          : `${user.name} ได้ลงนามอนุมัติ ทค.2 สัปดาห์ที่ ${submission.weekNumber} เรียบร้อยแล้ว${isLate ? " (บันทึกสถานะส่งล่าช้า)" : ""}`;

      await prisma.notification.createMany({
        data: submission.group.members.map((m) => ({
          userId: m.userId,
          title: notifTitle,
          message: notifMsg,
          link: "/tk2",
        })),
      });
    }

    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      filePath: savedPdf.filePath,
      nextStatus,
    });
  } catch (error) {
    console.error("Error signing TK2 PDF:", error);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดระหว่างประทับลายเซ็นลงเอกสาร ทค.2" },
      { status: 500 }
    );
  }
}
