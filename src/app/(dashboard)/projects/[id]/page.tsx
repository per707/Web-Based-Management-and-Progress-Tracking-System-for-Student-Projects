import { getCurrentUser } from "@/lib/auth";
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

  // Parallel fetch: group details and supporting catalog data
  const [group, chapterTasks, appendixTasks] = await Promise.all([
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
    prisma.deliverableTask.findMany({
      where: { category: { code: "CHAPTERS" } },
      orderBy: { sequence: "asc" },
    }),
    prisma.deliverableTask.findMany({
      where: { category: { code: "APPENDIX" } },
      orderBy: { sequence: "asc" },
    }),
  ]);

  if (!group) {
    notFound();
  }

  const tk2Schedules = await prisma.weeklyTk2Schedule.findMany({
    where: group.trackId ? { trackId: group.trackId } : undefined,
    orderBy: { weekNumber: "asc" },
  });

  // Strict Role-Based Access Control
  if (user.role === "ADVISOR" && group.advisorId !== user.id) {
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

  if (user.role === "STUDENT" && !group.members.some((m: any) => m.userId === user.id)) {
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

  return (
    <GroupProjectArchiveView
      currentUser={user}
      group={group}
      chapterTasks={chapterTasks}
      tk2Schedules={tk2Schedules}
      appendixTasks={appendixTasks}
      submissions={group.submissions || []}
    />
  );
}

