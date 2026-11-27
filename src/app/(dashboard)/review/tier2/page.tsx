import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { ReviewQueueClientView } from "@/components/ReviewQueueClientView";

export default async function Tier2ReviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  // Scope Tier 2 submissions to groups belonging to the instructor's own CourseTracks
  const submissions = await prisma.submission.findMany({
    where: {
      status: "SUBMITTED_TIER2",
      ...(!isSuperAdmin(user)
        ? {
            group: {
              track: {
                instructorId: user.id,
              },
            },
          }
        : {}),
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
          track: { select: { level: true, majorName: true } },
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
      currentTier={2}
      tierTitle="การพิจารณาอนุมัติเอกสารโครงงาน (ระดับอาจารย์ประจำวิชา)"
      tierSubtitle="เมื่อท่านอนุมัติ สถานะจะเปลี่ยนเป็น 'อนุมัติสมบูรณ์' และปลดล็อกขั้นตอนถัดไปให้อัตโนมัติทันที"
      tierTag="ระดับที่ 2: การพิจารณาอนุมัติขั้นสุดท้ายโดยอาจารย์ประจำวิชา"
      themeColor="blue"
    />
  );
}
