import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  deleteProtectedFile,
  isPngBuffer,
  saveProtectedBuffer,
} from "@/lib/fileStorage";

const MAX_SIGNATURE_BYTES = 5 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" }, { status: 401 });
  }

  return NextResponse.json({
    savedSignatureUrl: user.savedSignatureUrl || null,
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const signatureEntry = formData.get("signature");
    const signatureFile = signatureEntry instanceof File ? signatureEntry : null;

    if (!signatureFile || signatureFile.size === 0) {
      return NextResponse.json({ error: "ไม่พบไฟล์รูปลายเซ็น PNG" }, { status: 400 });
    }
    if (signatureFile.size > MAX_SIGNATURE_BYTES) {
      return NextResponse.json({ error: "ขนาดไฟล์ลายเซ็นต้องไม่เกิน 5 MB" }, { status: 400 });
    }

    const bytes = new Uint8Array(await signatureFile.arrayBuffer());
    if (!isPngBuffer(bytes)) {
      return NextResponse.json(
        { error: "ไฟล์ลายเซ็นต้องเป็นรูปแบบ PNG ที่ถูกต้องเท่านั้น" },
        { status: 400 }
      );
    }

    const saved = await saveProtectedBuffer({
      buffer: bytes,
      prefix: `sig_${user.id}`,
      extension: ".png",
      contentType: "image/png",
    });

    if ("error" in saved) {
      return NextResponse.json({ error: saved.error }, { status: 500 });
    }

    const previousUrl = user.savedSignatureUrl;

    await prisma.user.update({
      where: { id: user.id },
      data: { savedSignatureUrl: saved.filePath },
    });

    if (previousUrl && previousUrl !== saved.filePath) {
      await deleteProtectedFile(previousUrl);
    }

    return NextResponse.json({
      success: true,
      savedSignatureUrl: saved.filePath,
    });
  } catch (err) {
    console.error("Failed to save personal signature:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกลายเซ็นประจำตัวได้" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" }, { status: 401 });
  }

  const previousUrl = user.savedSignatureUrl;
  await prisma.user.update({
    where: { id: user.id },
    data: { savedSignatureUrl: null },
  });

  if (previousUrl) {
    await deleteProtectedFile(previousUrl);
  }

  return NextResponse.json({ success: true });
}
