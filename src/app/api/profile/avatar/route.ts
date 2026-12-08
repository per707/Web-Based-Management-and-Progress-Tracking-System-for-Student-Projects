import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  deleteProtectedFile,
  isJpegBuffer,
  isPngBuffer,
  isWebpBuffer,
  saveProtectedBuffer,
} from "@/lib/fileStorage";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

function detectAvatarFormat(
  bytes: Uint8Array
): { extension: string; contentType: string } | null {
  if (isPngBuffer(bytes)) {
    return { extension: ".png", contentType: "image/png" };
  }
  if (isJpegBuffer(bytes)) {
    return { extension: ".jpg", contentType: "image/jpeg" };
  }
  if (isWebpBuffer(bytes)) {
    return { extension: ".webp", contentType: "image/webp" };
  }
  return null;
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนอัปโหลดรูปโปรไฟล์" },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const avatarEntry = formData.get("avatar");
    const avatarFile = avatarEntry instanceof File ? avatarEntry : null;

    if (!avatarFile || avatarFile.size === 0) {
      return NextResponse.json(
        { error: "ไม่พบไฟล์รูปโปรไฟล์ที่เลือก" },
        { status: 400 }
      );
    }

    if (avatarFile.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: "ขนาดรูปโปรไฟล์ต้องไม่เกิน 2 MB" },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await avatarFile.arrayBuffer());
    const detected = detectAvatarFormat(bytes);
    if (!detected) {
      return NextResponse.json(
        { error: "รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WEBP เท่านั้น" },
        { status: 400 }
      );
    }

    const saved = await saveProtectedBuffer({
      buffer: bytes,
      prefix: `avatar_${user.id}`,
      extension: detected.extension,
      contentType: detected.contentType,
    });

    if ("error" in saved) {
      return NextResponse.json({ error: saved.error }, { status: 500 });
    }

    const previousUrl = user.avatarUrl;

    await prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl: saved.filePath },
    });

    if (previousUrl && previousUrl !== saved.filePath) {
      await deleteProtectedFile(previousUrl);
    }

    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      avatarUrl: saved.filePath,
    });
  } catch (err) {
    console.error("Failed to upload profile avatar:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปโหลดรูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนลบรูปโปรไฟล์" },
      { status: 401 }
    );
  }

  try {
    const previousUrl = user.avatarUrl;
    await prisma.user.update({
      where: { id: user.id },
      data: { avatarUrl: null },
    });

    if (previousUrl) {
      await deleteProtectedFile(previousUrl);
    }

    revalidatePath("/", "layout");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Failed to delete profile avatar:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบรูปโปรไฟล์ได้" },
      { status: 500 }
    );
  }
}
