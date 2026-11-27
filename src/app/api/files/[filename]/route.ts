import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin, SUBMISSIONS_BUCKET, isLocalStorageDriver } from "@/lib/supabase";
import fs from "node:fs/promises";
import path from "node:path";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  // 1. Authentication Check: reject any unauthenticated visitor immediately
  const user = await getCurrentUser();
  if (!user) {
    return new NextResponse("Unauthorized: กรุณาเข้าสู่ระบบก่อนดาวน์โหลดหรือเปิดดูเอกสาร", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const { filename } = await params;
  const decodedFilename = decodeURIComponent(filename);

  // Path Traversal Security Guard
  const safeFilename = path.basename(decodedFilename);
  if (
    !safeFilename ||
    safeFilename !== decodedFilename ||
    decodedFilename.includes("..") ||
    decodedFilename.includes("/") ||
    decodedFilename.includes("\\")
  ) {
    return new NextResponse("Forbidden: รูปแบบชื่อไฟล์ไม่ถูกต้องหรือมีความเสี่ยงด้านความปลอดภัย", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // 2. Database Lookup: check saved personal signature, submission, OR topicDefense document
  const safePath = `/api/files/${safeFilename}`;
  const [signatureOwner, submission, defenseRecord] = await Promise.all([
    prisma.user.findFirst({
      where: { savedSignatureUrl: safePath },
      select: { id: true },
    }),
    prisma.submission.findFirst({
      where: {
        OR: [
          { filePath: safePath },
          { filePath: `/uploads/${safeFilename}` },
          { filePath: { contains: safeFilename } },
        ],
      },
      select: {
        id: true,
        fileName: true,
        filePath: true,
        group: {
          select: {
            advisorId: true,
            members: { select: { userId: true } },
            track: { select: { instructorId: true } },
          },
        },
      },
    }),
    prisma.topicDefense.findFirst({
      where: {
        OR: [
          { tk1FileUrl: safePath },
          { tk1SignedBackupUrl: safePath },
          { presentationUrl: safePath },
          { conditionFile: safePath },
        ],
      },
      select: {
        id: true,
        expertId: true,
        tk1FileName: true,
        group: {
          select: {
            advisorId: true,
            members: { select: { userId: true } },
            track: { select: { instructorId: true } },
          },
        },
      },
    }),
  ]);

  // 3. Authorization Check
  if (safeFilename.startsWith("sig_") || signatureOwner) {
    if (!signatureOwner || (signatureOwner.id !== user.id && !isSuperAdmin(user))) {
      return new NextResponse("Forbidden: ไม่สามารถเข้าถึงรูปลายเซ็นส่วนตัวของผู้อื่นได้", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  } else {
    const ownedGroup = submission?.group || defenseRecord?.group;
    if (ownedGroup) {
      const isStudentInGroup = ownedGroup.members.some((m: any) => m.userId === user.id);
      const isAdvisorOfGroup = ownedGroup.advisorId === user.id;
      const isInvitedExpert = defenseRecord?.expertId === user.id;
      const isTrackInstructor = ownedGroup.track?.instructorId === user.id;
      const isHeadOrAdmin = isDepartmentHeadUser(user) || isSuperAdmin(user);

      if (
        !isStudentInGroup &&
        !isAdvisorOfGroup &&
        !isInvitedExpert &&
        !isTrackInstructor &&
        !isHeadOrAdmin
      ) {
        return new NextResponse(
          "Forbidden: ท่านไม่มีสิทธิ์เข้าถึงหรือดาวน์โหลดเอกสารของกลุ่มโครงงานนี้",
          {
            status: 403,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          }
        );
      }
    } else {
      if (user.role !== "INSTRUCTOR" && !isSuperAdmin(user) && user.role !== "ADVISOR") {
        return new NextResponse("Forbidden: ไม่พบสิทธิ์ในการเข้าถึงไฟล์นี้", {
          status: 403,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }
  }

  // 4. File Resolution
  let fileBuffer: Buffer | null = null;

  if (!isLocalStorageDriver()) {
    try {
      const { data: fileBlob, error: downloadError } = await supabaseAdmin.storage
        .from(SUBMISSIONS_BUCKET)
        .download(safeFilename);

      if (fileBlob && !downloadError) {
        const arrayBuffer = await fileBlob.arrayBuffer();
        fileBuffer = Buffer.from(arrayBuffer);
      }
    } catch (err) {
      console.warn("Supabase storage read attempt failed, checking local disk fallback:", err);
    }
  }

  if (!fileBuffer) {
    const primaryPath = path.join(process.cwd(), "uploads", safeFilename);
    const fallbackPath = path.join(process.cwd(), "public", "uploads", safeFilename);

    try {
      fileBuffer = await fs.readFile(primaryPath);
    } catch {
      try {
        fileBuffer = await fs.readFile(fallbackPath);
      } catch {
        return new NextResponse("Not Found: ไม่พบไฟล์เอกสารนี้ในระบบจัดเก็บ", {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }
  }

  // 5. Stream file
  try {
    const ext = path.extname(safeFilename).toLowerCase();

    let contentType = "application/octet-stream";
    if (ext === ".pdf") {
      contentType = "application/pdf";
    } else if (ext === ".docx") {
      contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    } else if (ext === ".doc") {
      contentType = "application/msword";
    } else if (ext === ".pptx") {
      contentType =
        "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    } else if (ext === ".png") {
      contentType = "image/png";
    } else if (ext === ".jpg" || ext === ".jpeg") {
      contentType = "image/jpeg";
    }

    const downloadRequested = request.nextUrl.searchParams.get("download") === "1";
    const disposition = downloadRequested ? "attachment" : "inline";
    const safeDisplayName = encodeURIComponent(
      submission?.fileName || defenseRecord?.tk1FileName || decodedFilename
    );

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${disposition}; filename="${safeDisplayName}"; filename*=UTF-8''${safeDisplayName}`,
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
      },
    });
  } catch {
    return new NextResponse("Internal Server Error: ไม่สามารถอ่านไฟล์ได้", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
