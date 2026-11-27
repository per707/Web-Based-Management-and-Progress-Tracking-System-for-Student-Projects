import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdvisorRequestsClient } from "@/components/AdvisorRequestsClient";

export default async function AdvisorRequestsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADVISOR") {
    return <div className="p-8 text-center text-slate-500">เฉพาะอาจารย์ผู้เชี่ยวชาญเท่านั้น</div>;
  }

  // Parallel fetch pending advisor requests and active advised group count with lean user select
  const [pendingRequests, activeGroupsCount] = await Promise.all([
    prisma.projectGroup.findMany({
      where: {
        advisorId: user.id,
        status: "PENDING_ADVISOR",
      },
      include: {
        track: true,
        topicDefense: true,
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                studentCode: true,
                programLevel: true,
                majorCode: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.projectGroup.count({
      where: {
        advisorId: user.id,
        isLocked: true,
      },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
          <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">
            อาจารย์ (งานอาจารย์ที่ปรึกษา)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          คำขอเป็นที่ปรึกษาใหม่
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          พิจารณาเอกสาร ทค.1 และลงนามตอบรับเป็นที่ปรึกษาโครงงานให้กลุ่มนักศึกษา (ด่าน 1/3)
        </p>
      </div>

      <AdvisorRequestsClient
        advisorName={user.name}
        pendingRequests={pendingRequests}
        activeGroupsCount={activeGroupsCount}
      />
    </div>
  );
}

