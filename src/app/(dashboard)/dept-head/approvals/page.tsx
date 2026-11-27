import { getCurrentUser } from "@/lib/auth";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DeptHeadApprovalsClient } from "@/components/DeptHeadApprovalsClient";
import { ShieldAlert } from "lucide-react";

export default async function DeptHeadApprovalsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!isDepartmentHeadUser(user) && !isSuperAdmin(user)) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-3 bg-white border border-slate-200 rounded-2xl shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-800">
          เฉพาะหัวหน้าแผนกวิชาหรือผู้ดูแลระบบเท่านั้น
        </h3>
        <p className="text-xs text-slate-500">
          หน้านี้ใช้สำหรับลงนามอนุมัติเอกสารเสนอหัวข้อ ทค.1 ระดับแผนกวิชา
        </p>
      </div>
    );
  }

  const [pendingGroups, reviewedGroups] = await Promise.all([
    prisma.projectGroup.findMany({
      where: {
        topicDefense: {
          tk1Status: "PENDING_DEPT_HEAD",
        },
      },
      include: {
        advisor: { select: { id: true, name: true } },
        track: {
          include: {
            instructor: { select: { id: true, name: true } },
          },
        },
        members: {
          include: {
            user: { select: { id: true, name: true, studentCode: true } },
          },
        },
        topicDefense: true,
      },
      orderBy: { updatedAt: "asc" },
    }),
    prisma.projectGroup.findMany({
      where: {
        topicDefense: {
          tk1Status: { in: ["APPROVED", "CHANGES_REQUESTED_DEPT_HEAD"] },
        },
      },
      include: {
        track: { select: { level: true, majorName: true } },
        topicDefense: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <DeptHeadApprovalsClient
      signerName={user.name}
      pendingGroups={pendingGroups}
      reviewedGroups={reviewedGroups}
    />
  );
}
