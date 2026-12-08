import path from "node:path";
import fs from "node:fs/promises";
import { safeDecodeFilename } from "@/lib/actionGuards";
import { supabaseAdmin, SUBMISSIONS_BUCKET, isLocalStorageDriver } from "@/lib/supabase";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export function isPdfBuffer(buf: Uint8Array): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46
  );
}

export function isPngBuffer(buf: Uint8Array): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

export function isJpegBuffer(buf: Uint8Array): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

export function isWebpBuffer(buf: Uint8Array): boolean {
  return (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  );
}

export async function saveProtectedBuffer(params: {
  buffer: Buffer | Uint8Array;
  prefix: string;
  extension: string;
  contentType: string;
}): Promise<{ filePath: string; storedFileName: string } | { error: string }> {
  const { buffer, prefix, extension, contentType } = params;
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeExt = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  const storedFileName = `${safePrefix}_${Date.now()}${safeExt}`;
  const nodeBuf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

  if (isLocalStorageDriver()) {
    const uploadDir = path.join(process.cwd(), "uploads");
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), nodeBuf);
    } catch (err) {
      console.error("Local protected buffer write error:", err);
      return { error: "เกิดข้อผิดพลาดในการบันทึกไฟล์ในเครื่อง (Local Storage)" };
    }
  } else {
    const { error: storageError } = await supabaseAdmin.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(storedFileName, nodeBuf, {
        contentType,
        upsert: true,
      });

    if (storageError) {
      console.error("Supabase Storage buffer upload error:", storageError);
      return {
        error: `เกิดข้อผิดพลาดในการบันทึกไฟล์ไปยัง Cloud Storage: ${storageError.message}`,
      };
    }

    try {
      const uploadDir = path.join(process.cwd(), "uploads");
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), nodeBuf);
    } catch {
      // Optional local mirror should not fail cloud upload
    }
  }

  return {
    filePath: `/api/files/${storedFileName}`,
    storedFileName,
  };
}

export async function readProtectedFileBuffer(filePathOrUrl?: string | null): Promise<Buffer | null> {
  if (!filePathOrUrl) return null;
  const decoded = safeDecodeFilename(filePathOrUrl);
  if (!decoded) return null;
  const safeFilename = path.basename(decoded);
  if (
    !safeFilename ||
    safeFilename.includes("..") ||
    safeFilename.includes("/") ||
    safeFilename.includes("\\")
  ) {
    return null;
  }

  if (!isLocalStorageDriver()) {
    try {
      const { data: fileBlob, error: downloadError } = await supabaseAdmin.storage
        .from(SUBMISSIONS_BUCKET)
        .download(safeFilename);

      if (fileBlob && !downloadError) {
        const arrayBuffer = await fileBlob.arrayBuffer();
        return Buffer.from(arrayBuffer);
      }
    } catch (err) {
      console.warn("Supabase storage read failed, checking local fallback:", err);
    }
  }

  const primaryPath = path.join(process.cwd(), "uploads", safeFilename);
  const fallbackPath = path.join(process.cwd(), "public", "uploads", safeFilename);
  try {
    return await fs.readFile(primaryPath);
  } catch {
    try {
      return await fs.readFile(fallbackPath);
    } catch {
      return null;
    }
  }
}

export async function deleteProtectedFile(filePathOrUrl?: string | null): Promise<void> {
  if (!filePathOrUrl) return;
  const decoded = safeDecodeFilename(filePathOrUrl);
  if (!decoded) return;
  const safeFilename = path.basename(decoded);
  if (!safeFilename || safeFilename.includes("..")) return;

  if (!isLocalStorageDriver()) {
    try {
      await supabaseAdmin.storage.from(SUBMISSIONS_BUCKET).remove([safeFilename]);
    } catch (err) {
      console.warn("Could not delete file from Supabase Storage:", safeFilename, err);
    }
  }

  for (const localPath of [
    path.join(process.cwd(), "uploads", safeFilename),
    path.join(process.cwd(), "public", "uploads", safeFilename),
  ]) {
    try {
      await fs.unlink(localPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn("Could not delete local file:", localPath, err);
      }
    }
  }
}

export async function saveProtectedUpload(params: {
  file: File;
  prefix: string;
  allowPptx?: boolean;
  pdfOnly?: boolean;
  imageOnly?: boolean;
}): Promise<{ filePath: string; fileName: string; fileSize: number; fileType: string } | { error: string }> {
  const { file, prefix, allowPptx = false, pdfOnly = false, imageOnly = false } = params;

  if (!(file instanceof File) || file.size === 0) {
    return { error: "ไม่พบไฟล์ที่อัปโหลดหรือไฟล์มีขนาดเป็น 0" };
  }

  const allowedExtensions = imageOnly
    ? [".png", ".jpg", ".jpeg", ".webp"]
    : pdfOnly
    ? [".pdf"]
    : allowPptx
    ? [".pdf", ".docx", ".pptx"]
    : [".pdf", ".docx"];

  const fileExt = path.extname(file.name).toLowerCase();
  if (!allowedExtensions.includes(fileExt)) {
    return {
      error: imageOnly
        ? "รองรับเฉพาะไฟล์รูปภาพ .png, .jpg, .jpeg หรือ .webp เท่านั้น"
        : pdfOnly
        ? "รองรับเฉพาะไฟล์นามสกุล .pdf เท่านั้น"
        : allowPptx
        ? "อนุญาตเฉพาะไฟล์ .pdf, .docx หรือ .pptx เท่านั้น"
        : "อนุญาตเฉพาะไฟล์นามสกุล .pdf หรือ .docx เท่านั้น",
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "ขนาดไฟล์ต้องไม่เกิน 25 MB" };
  }

  const arrayBuffer = await file.arrayBuffer();
  const fileBuffer = Buffer.from(arrayBuffer);
  const headerBytes = fileBuffer.subarray(0, 12);

  if (fileExt === ".pdf") {
    if (!isPdfBuffer(headerBytes)) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบ PDF ที่ถูกต้อง (MIME-Type Mismatch)" };
    }
  } else if (fileExt === ".png") {
    if (!isPngBuffer(headerBytes)) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบรูปภาพ PNG ที่ถูกต้อง" };
    }
  } else if (fileExt === ".jpg" || fileExt === ".jpeg") {
    if (!isJpegBuffer(headerBytes)) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบรูปภาพ JPEG ที่ถูกต้อง" };
    }
  } else if (fileExt === ".webp") {
    if (!isWebpBuffer(headerBytes)) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบรูปภาพ WebP ที่ถูกต้อง" };
    }
  } else if (fileExt === ".docx" || fileExt === ".pptx") {
    const isZipOffice =
      headerBytes[0] === 0x50 &&
      headerBytes[1] === 0x4b &&
      headerBytes[2] === 0x03 &&
      headerBytes[3] === 0x04;
    if (!isZipOffice) {
      return { error: `เนื้อหาของไฟล์ไม่ใช่รูปแบบ ${fileExt} ที่ถูกต้อง (MIME-Type Mismatch)` };
    }
  }

  let uploadMimeType = file.type || "application/octet-stream";
  if (fileExt === ".pdf") {
    uploadMimeType = "application/pdf";
  } else if (fileExt === ".png") {
    uploadMimeType = "image/png";
  } else if (fileExt === ".jpg" || fileExt === ".jpeg") {
    uploadMimeType = "image/jpeg";
  } else if (fileExt === ".webp") {
    uploadMimeType = "image/webp";
  } else if (fileExt === ".docx") {
    uploadMimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  } else if (fileExt === ".pptx") {
    uploadMimeType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }

  const saved = await saveProtectedBuffer({
    buffer: fileBuffer,
    prefix,
    extension: fileExt,
    contentType: uploadMimeType,
  });

  if ("error" in saved) {
    return saved;
  }

  return {
    filePath: saved.filePath,
    fileName: file.name,
    fileSize: file.size,
    fileType: uploadMimeType,
  };
}
