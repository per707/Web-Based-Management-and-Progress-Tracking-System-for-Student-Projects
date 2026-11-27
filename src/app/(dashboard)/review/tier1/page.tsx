import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReviewQueueClientView } from "@/components/ReviewQueueClientView";

export default async function Tier1ReviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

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
      submittedAt: true,
      weekNumber: true,
      status: true,
      group: {
        select: {
          projectCode: true,
          titleTh: true,
          advisor: { select: { name: true } },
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
      tierTitle="การพิจารณาเอกสารโครงงาน (ระดับอาจารย์ที่ปรึกษา)"
      tierSubtitle="หากเห็นชอบ เอกสารจะถูกส่งต่อให้อาจารย์ประจำวิชาพิจารณาอนุมัติ / หากมีข้อเสนอแนะให้ปรับปรุง จะส่งคืนให้นักศึกษาแก้ไข"
      tierTag="ระดับที่ 1: การพิจารณากลั่นกรองโดยอาจารย์ที่ปรึกษา"
      themeColor="purple"
    />
  );
}
