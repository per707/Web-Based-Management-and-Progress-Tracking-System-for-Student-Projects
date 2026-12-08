import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isAuthorizedExpertFileStatus, safeDecodeFilename } from "@/lib/actionGuards";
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
  const user = await getSessionUser();
  if (!user) {
    return new NextResponse("Unauthorized: กรุณาเข้าสู่ระบบก่อนดาวน์โหลดหรือเปิดดูเอกสาร", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const { filename } = await params;
  const decodedFilename = safeDecodeFilename(filename);
  if (decodedFilename === null) {
    return new NextResponse("Bad Request: รูปแบบชื่อไฟล์ไม่ถูกต้อง", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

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

  // 2. Database Lookup & 3. Authorization Check
  const safePath = `/api/files/${safeFilename}`;
  let submission: {
    id: string;
    fileName: string | null;
    filePath: string | null;
    group: {
      advisorId: string | null;
      members: Array<{ userId: string }>;
      track: { instructorId: string | null } | null;
    };
  } | null = null;
  let defenseRecord: {
    id: string;
    expertId: string | null;
    expertStatus: string;
    tk1FileName: string | null;
    group: {
      advisorId: string | null;
      members: Array<{ userId: string }>;
      track: { instructorId: string | null } | null;
    };
  } | null = null;
  let assignmentItem: {
    fileName: string | null;
    submission: {
      group: {
        advisorId: string | null;
        members: Array<{ userId: string }>;
        track: { instructorId: string | null } | null;
      };
    };
  } | null = null;

  if (safeFilename.startsWith("sig_")) {
    const signatureOwner = await prisma.user.findFirst({
      where: { savedSignatureUrl: safePath },
      select: { id: true },
    });
    if (!signatureOwner || (signatureOwner.id !== user.id && !isSuperAdmin(user))) {
      return new NextResponse("Forbidden: ไม่สามารถเข้าถึงรูปลายเซ็นส่วนตัวของผู้อื่นได้", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  } else if (safeFilename.startsWith("avatar_")) {
    const avatarOwner = await prisma.user.findFirst({
      where: { avatarUrl: safePath },
      select: { id: true },
    });
    if (!avatarOwner) {
      return new NextResponse("Not Found: ไม่พบรูปโปรไฟล์นี้", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  } else {
    const [sub, def, asgItem] = await Promise.all([
      prisma.submission.findFirst({
        where: {
          OR: [
            { filePath: safePath },
            { signedBackupUrl: safePath },
            { filePath: `/uploads/${safeFilename}` },
          ],
        },
        select: {
          id: true,
          fileName: true,
          filePath: true,
          group: {
            select: {
              advisorId: true,
              members: {
                where: { status: "ACCEPTED" },
                select: { userId: true },
              },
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
          expertStatus: true,
          tk1FileName: true,
          group: {
            select: {
              advisorId: true,
              members: {
                where: { status: "ACCEPTED" },
                select: { userId: true },
              },
              track: { select: { instructorId: true } },
            },
          },
        },
      }),
      prisma.assignmentSlotItem.findFirst({
        where: { filePath: safePath },
        select: {
          fileName: true,
          submission: {
            select: {
              group: {
                select: {
                  advisorId: true,
                  members: {
                    where: { status: "ACCEPTED" },
                    select: { userId: true },
                  },
                  track: { select: { instructorId: true } },
                },
              },
            },
          },
        },
      }),
    ]);
    submission = sub;
    defenseRecord = def;
    assignmentItem = asgItem;

    const ownedGroup =
      submission?.group || defenseRecord?.group || assignmentItem?.submission?.group;
    if (ownedGroup) {
      const isStudentInGroup = ownedGroup.members.some((m) => m.userId === user.id);
      const isAdvisorOfGroup = ownedGroup.advisorId === user.id;
      const isInvitedExpert =
        defenseRecord?.expertId === user.id &&
        isAuthorizedExpertFileStatus(defenseRecord?.expertStatus);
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
      return new NextResponse("Not Found: ไม่พบเอกสารนี้ในระบบ", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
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
    } else if (ext === ".webp") {
      contentType = "image/webp";
    }

    const downloadRequested = request.nextUrl.searchParams.get("download") === "1";
    const disposition = downloadRequested ? "attachment" : "inline";
    const safeDisplayName = encodeURIComponent(
      submission?.fileName ||
        defenseRecord?.tk1FileName ||
        assignmentItem?.fileName ||
        decodedFilename
    );

    const isAvatar = safeFilename.startsWith("avatar_");
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${disposition}; filename="${safeDisplayName}"; filename*=UTF-8''${safeDisplayName}`,
        "Cache-Control": isAvatar
          ? "private, max-age=300"
          : "private, no-cache, no-store, must-revalidate",
        ...(isAvatar ? {} : { Pragma: "no-cache", Expires: "0" }),
      },
    });
  } catch (err) {
    console.error("Failed to stream protected file:", err);
    return new NextResponse("Internal Server Error: ไม่สามารถอ่านไฟล์ได้", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
