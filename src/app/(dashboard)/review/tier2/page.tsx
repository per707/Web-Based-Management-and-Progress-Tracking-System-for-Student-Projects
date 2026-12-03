import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { ReviewQueueClientView } from "@/components/ReviewQueueClientView";

export default async function Tier2ReviewPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (user.role !== "INSTRUCTOR" && !isSuperAdmin(user)) {
    redirect("/dashboard");
  }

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
      currentTier={2}
      signerName={user.name}
      serverNowMs={Date.now()}
      tierTitle="การพิจารณาอนุมัติเอกสารโครงงาน (ระดับอาจารย์ประจำวิชา)"
      tierSubtitle="เมื่อท่านอนุมัติ สถานะจะเปลี่ยนเป็น 'อนุมัติสมบูรณ์' และปลดล็อกขั้นตอนถัดไปให้อัตโนมัติทันที"
      tierTag="ระดับที่ 2: การพิจารณาอนุมัติขั้นสุดท้ายโดยอาจารย์ประจำวิชา"
      themeColor="blue"
    />
  );
}
