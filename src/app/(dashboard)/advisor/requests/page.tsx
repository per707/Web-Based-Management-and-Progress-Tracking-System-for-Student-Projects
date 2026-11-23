import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdvisorRequestsClient } from "@/components/AdvisorRequestsClient";
import { Users, Clock, CheckCircle2, Sparkles, BookOpen } from "lucide-react";
import Link from "next/link";

export default async function AdvisorRequestsPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADVISOR") {
    return <div className="p-8 text-center text-slate-500">เฉพาะอาจารย์ผู้เชี่ยวชาญเท่านั้น</div>;
  }

  // 1. Pending requests waiting for this advisor's approval
  const pendingRequests = await prisma.projectGroup.findMany({
    where: {
      advisorId: user.id,
      status: "PENDING_ADVISOR",
    },
    include: {
      track: true,
      members: {
        include: { user: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  // 2. Active advised groups (already locked & accepted)
  const activeGroups = await prisma.projectGroup.findMany({
    where: {
      advisorId: user.id,
      isLocked: true,
    },
    include: {
      track: true,
      members: {
        include: { user: true },
      },
      topicDefense: {
        include: { expert: { select: { name: true } } },
      },
      submissions: {
        include: { task: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
          <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">
            อาจารย์ผู้เชี่ยวชาญ (Project Advisor)
          </span>
        </div>
        <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-0.5">
          คำขอเป็นที่ปรึกษา & โครงงานในความดูแล
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          พิจารณาตอบรับคำขอจากกลุ่มนักศึกษา และติดตามความก้าวหน้าโครงงานที่ท่านรับเป็นที่ปรึกษา
        </p>
      </div>

      <AdvisorRequestsClient
        advisorName={user.name}
        pendingRequests={pendingRequests}
        activeGroups={activeGroups}
      />
    </div>
  );
}

