import { getCurrentUser } from "@/lib/auth";
import { getEligibleAdvisorsAndExperts } from "@/lib/academic";
import { isDepartmentHeadUser, isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { ProjectsDirectoryClientView } from "@/components/ProjectsDirectoryClientView";
import { ShieldAlert } from "lucide-react";

export default async function DeptHeadProjectsPage() {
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
          หน้านี้ใช้สำหรับดูคลังโครงงานทั้งหมดทุกสาขาในระดับแผนกวิชา
        </p>
      </div>
    );
  }

  const [projects, advisorsList] = await Promise.all([
    prisma.projectGroup.findMany({
      select: {
        id: true,
        projectCode: true,
        titleTh: true,
        titleEn: true,
        status: true,
        advisor: { select: { id: true, name: true } },
        track: { select: { id: true, code: true, level: true, majorName: true, totalWeeks: true } },
        members: {
          select: {
            user: { select: { name: true, studentCode: true, username: true } },
          },
        },
        topicDefense: { select: { status: true } },
        submissions: {
          select: {
            status: true,
            weekNumber: true,
            task: { select: { code: true } },
          },
        },
      },
      orderBy: { projectCode: "asc" },
    }),
    getEligibleAdvisorsAndExperts().then((rows) => rows.map((r) => ({ id: r.id, name: r.name }))),
  ]);

  return (
    <ProjectsDirectoryClientView
      userRole="DEPT_HEAD"
      userName={user.name}
      projects={projects}
      advisorsList={advisorsList}
    />
  );
}
