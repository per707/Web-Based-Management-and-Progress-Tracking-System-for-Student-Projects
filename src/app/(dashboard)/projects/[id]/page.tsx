import { getCurrentUser } from "@/lib/auth";
import { getCachedTaskCategories } from "@/lib/masterData";
import { isSuperAdmin, isDepartmentHeadUser } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { GroupProjectArchiveView } from "@/components/GroupProjectArchiveView";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default async function ProjectArchivePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;

  // Parallel fetch: group details (with track weeklySchedules) and cached task categories
  const [group, taskCategories] = await Promise.all([
    prisma.projectGroup.findUnique({
      where: { id },
      include: {
        advisor: {
          select: { id: true, name: true, email: true, department: true },
        },
        track: {
          include: {
            term: true,
            instructor: { select: { id: true, name: true } },
            weeklySchedules: {
              orderBy: { weekNumber: "asc" },
              select: {
                id: true,
                weekNumber: true,
                title: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        },
        members: {
          select: {
            id: true,
            roleInGroup: true,
            status: true,
            userId: true,
            user: {
              select: { id: true, name: true, studentCode: true, username: true, programLevel: true, majorCode: true },
            },
          },
        },
        topicDefense: true,
        submissions: {
          include: {
            task: {
              select: {
                id: true,
                code: true,
                title: true,
                sequence: true,
                categoryId: true,
                category: { select: { id: true, code: true, title: true } },
              },
            },
            submittedBy: {
              select: { id: true, name: true, role: true },
            },
            feedbacks: {
              select: {
                id: true,
                reviewerTier: true,
                action: true,
                comment: true,
                createdAt: true,
                reviewer: { select: { id: true, name: true, role: true } },
              },
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: { updatedAt: "desc" },
        },
      },
    }),
    getCachedTaskCategories(),
  ]);

  if (!group) {
    notFound();
  }

  const chapterTasks = taskCategories.find((c) => c.code === "CHAPTERS")?.tasks ?? [];
  const appendixTasks = taskCategories.find((c) => c.code === "APPENDIX")?.tasks ?? [];
  const tk2Schedules = group.track?.weeklySchedules ?? [];

  // Strict Role-Based Access Control
  if (
    user.role === "ADVISOR" &&
    !isSuperAdmin(user) &&
    !isDepartmentHeadUser(user) &&
    group.advisorId !== user.id
  ) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-slate-800">
          ท่านไม่มีสิทธิ์เข้าถึงเอกสารของโครงงานกลุ่มนี้
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          อาจารย์ที่ปรึกษาสามารถเปิดดูเอกสารได้เฉพาะกลุ่มโครงงานที่ตนเองเป็นที่ปรึกษาเท่านั้น เพื่อความเป็นส่วนตัวและความปลอดภัยของข้อมูลนักศึกษา
        </p>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับไปยังโครงงานในความดูแลของท่าน</span>
        </Link>
      </div>
    );
  }

  if (
    user.role === "INSTRUCTOR" &&
    !isSuperAdmin(user) &&
    !isDepartmentHeadUser(user) &&
    group.track?.instructorId &&
    group.track.instructorId !== user.id
  ) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-slate-800">
          กลุ่มโครงงานนี้ไม่อยู่ในระดับชั้น/สาขางานที่ท่านรับผิดชอบ
        </h3>
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับไปยังรายการโครงงานของสาขา</span>
        </Link>
      </div>
    );
  }

  if (
    user.role === "STUDENT" &&
    !group.members.some((m: any) => m.userId === user.id && m.status === "ACCEPTED")
  ) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="text-lg font-bold text-slate-800">
          ท่านไม่มีสิทธิ์เข้าถึงเอกสารของกลุ่มอื่น
        </h3>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับหน้าแดชบอร์ดโครงงานของตนเอง</span>
        </Link>
      </div>
    );
  }

  const assignments = group.trackId
    ? await prisma.courseAssignment.findMany({
        where: { trackId: group.trackId },
        include: {
          slots: { orderBy: { sequence: "asc" } },
          submissions: {
            where: { groupId: group.id },
            include: {
              submittedBy: { select: { name: true } },
              reviewedBy: { select: { name: true } },
              items: true,
            },
          },
        },
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      })
    : [];

  return (
    <GroupProjectArchiveView
      currentUser={user}
      group={group}
      chapterTasks={chapterTasks}
      tk2Schedules={tk2Schedules}
      appendixTasks={appendixTasks}
      submissions={group.submissions || []}
      assignments={assignments}
    />
  );
}

