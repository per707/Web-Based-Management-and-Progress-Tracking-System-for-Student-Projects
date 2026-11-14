import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ReviewQueueClientView } from "@/components/ReviewQueueClientView";

export default async function Tier2ReviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Find submissions waiting for Tier 2 review (Course Instructor)
  const submissions = await prisma.submission.findMany({
    where: {
      status: "SUBMITTED_TIER2",
    },
    include: {
      group: { include: { advisor: true } },
      task: { include: { category: true } },
      submittedBy: true,
    },
    orderBy: { submittedAt: "asc" },
  });

  return (
    <ReviewQueueClientView
      submissions={submissions}
      currentTier={2}
      tierTitle="คิวตรวจงานด่าน 2 (อาจารย์ประจำวิชา - ด่านสุดท้าย)"
      tierSubtitle="เมื่อท่านอนุมัติ สถานะจะเปลี่ยนเป็น 'ผ่านสมบูรณ์' และปลดล็อกงานขั้นถัดไปให้อัตโนมัติทันที"
      tierTag="ด่านที่ 2: การตรวจด่านสุดท้ายโดยอาจารย์ประจำวิชา"
      themeColor="blue"
    />
  );
}
