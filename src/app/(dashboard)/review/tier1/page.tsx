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
      currentTier={1}
      tierTitle="คิวตรวจงานด่าน 1 (อาจารย์ที่ปรึกษา)"
      tierSubtitle="หากอนุมัติ งานจะถูกส่งต่อไปเข้าคิวอาจารย์ประจำวิชา (ด่าน 2) / หากสั่งแก้ จะตีกลับไปที่นักศึกษาพร้อมโน้ต"
      tierTag="ด่านที่ 1: การตรวจกลั่นกรองโดยอาจารย์ที่ปรึกษา"
      themeColor="purple"
    />
  );
}
