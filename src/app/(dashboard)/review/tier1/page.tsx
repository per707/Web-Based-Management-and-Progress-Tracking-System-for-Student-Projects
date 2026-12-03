import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { ReviewQueueClientView } from "@/components/ReviewQueueClientView";

export default async function Tier1ReviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (user.role !== "ADVISOR" && !isSuperAdmin(user)) {
    redirect("/dashboard");
  }

  // Find submissions waiting for Tier 1 review
  // For advisor, filter by groups they advise. For admin/preview, show all.
  const submissions = await prisma.submission.findMany({
    where: {
      status: "SUBMITTED_TIER1",
      ...(user.role === "ADVISOR" ? { group: { advisorId: user.id } } : {}),
    },
    select: {
      id: true,
      fileName: true,
      filePath: true,
      fileSize: true,
      firstSubmittedAt: true,
      submittedAt: true,
      signedBackupUrl: true,
      isLate: true,
      weekNumber: true,
      status: true,
      group: {
        select: {
          id: true,
          projectCode: true,
          titleTh: true,
          advisor: { select: { name: true } },
          topicDefense: {
            select: {
              status: true,
              examinedAt: true,
              conditionApprovedAt: true,
              updatedAt: true,
            },
          },
          track: {
            select: {
              id: true,
              level: true,
              majorName: true,
              weeklySchedules: {
                orderBy: { weekNumber: "asc" },
                select: {
                  weekNumber: true,
                  startDate: true,
                  endDate: true,
                },
              },
            },
          },
        },
      },
      task: {
        select: {
          code: true,
          title: true,
          category: { select: { code: true } },
        },
      },
      submittedBy: { select: { name: true } },
    },
    orderBy: { submittedAt: "asc" },
    take: 100,
  });

  return (
    <ReviewQueueClientView
      submissions={submissions}
      currentTier={1}
      signerName={user.name}
      serverNowMs={Date.now()}
      tierTitle="การพิจารณาเอกสารโครงงาน (ระดับอาจารย์ที่ปรึกษา)"
      tierSubtitle="หากเห็นชอบ เอกสารจะถูกส่งต่อให้อาจารย์ประจำวิชาพิจารณาอนุมัติ / หากมีข้อเสนอแนะให้ปรับปรุง จะส่งคืนให้นักศึกษาแก้ไข"
      tierTag="ระดับที่ 1: การพิจารณากลั่นกรองโดยอาจารย์ที่ปรึกษา"
      themeColor="purple"
    />
  );
}
