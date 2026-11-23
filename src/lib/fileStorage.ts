import path from "node:path";
import fs from "node:fs/promises";
import { supabaseAdmin, SUBMISSIONS_BUCKET, isLocalStorageDriver } from "@/lib/supabase";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export async function saveProtectedUpload(params: {
  file: File;
  prefix: string;
  allowPptx?: boolean;
}): Promise<{ filePath: string; fileName: string; fileSize: number; fileType: string } | { error: string }> {
  const { file, prefix, allowPptx = false } = params;

  if (!file || file.size === 0) {
    return { error: "ไม่พบไฟล์ที่อัปโหลดหรือไฟล์มีขนาดเป็น 0" };
  }

  const allowedExtensions = allowPptx ? [".pdf", ".docx", ".pptx"] : [".pdf", ".docx"];
  const fileExt = path.extname(file.name).toLowerCase();
  if (!allowedExtensions.includes(fileExt)) {
    return {
      error: allowPptx
        ? "อนุญาตเฉพาะไฟล์ .pdf, .docx หรือ .pptx เท่านั้น"
        : "อนุญาตเฉพาะไฟล์นามสกุล .pdf หรือ .docx เท่านั้น",
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: "ขนาดไฟล์ต้องไม่เกิน 25 MB" };
  }

  const arrayBuffer = await file.arrayBuffer();
  const fileBuffer = Buffer.from(arrayBuffer);
  const headerBytes = fileBuffer.subarray(0, 4);

  if (fileExt === ".pdf") {
    const isPdf =
      headerBytes[0] === 0x25 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x44 &&
      headerBytes[3] === 0x46;
    if (!isPdf) {
      return { error: "เนื้อหาของไฟล์ไม่ใช่รูปแบบ PDF ที่ถูกต้อง (MIME-Type Mismatch)" };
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

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "");
  const storedFileName = `${safePrefix}_${Date.now()}${fileExt}`;

  let uploadMimeType = file.type || "application/octet-stream";
  if (fileExt === ".pdf") {
    uploadMimeType = "application/pdf";
  } else if (fileExt === ".docx") {
    uploadMimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  } else if (fileExt === ".pptx") {
    uploadMimeType = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  }

  if (isLocalStorageDriver()) {
    const uploadDir = path.join(process.cwd(), "uploads");
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), fileBuffer);
    } catch (err) {
      console.error("Local protected upload write error:", err);
      return { error: "เกิดข้อผิดพลาดในการบันทึกไฟล์ในเครื่อง (Local Storage)" };
    }
  } else {
    const { error: storageError } = await supabaseAdmin.storage
      .from(SUBMISSIONS_BUCKET)
      .upload(storedFileName, fileBuffer, {
        contentType: uploadMimeType,
        upsert: true,
      });

    if (storageError) {
      console.error("Supabase Storage protected upload error:", storageError);
      return { error: `เกิดข้อผิดพลาดในการอัปโหลดไฟล์ไปยัง Cloud Storage: ${storageError.message}` };
    }

    try {
      const uploadDir = path.join(process.cwd(), "uploads");
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, storedFileName), fileBuffer);
    } catch {
      // Optional local mirror should not fail cloud upload
    }
  }

  return {
    filePath: `/api/files/${storedFileName}`,
    fileName: file.name,
    fileSize: file.size,
    fileType: uploadMimeType,
  };
}
