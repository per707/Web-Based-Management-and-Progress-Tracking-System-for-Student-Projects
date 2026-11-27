import { getCurrentUser } from "@/lib/auth";
import { getEligibleAdvisorsAndExperts } from "@/lib/academic";
import { isSuperAdmin } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { ProjectsDirectoryClientView } from "@/components/ProjectsDirectoryClientView";

export default async function ProjectsDirectoryPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  // Student redirection
  if (user.role === "STUDENT") {
    const studentGroup = user.groupMemberships?.[0]?.group;
    if (studentGroup) {
      redirect(`/projects/${studentGroup.id}`);
    } else {
      redirect("/group");
    }
  }

  // Advisor query: strictly groups where this user is advisor
  let projects: any[] = [];
  let advisorsList: { id: string; name: string }[] = [];

  if (user.role === "ADVISOR") {
    projects = await prisma.projectGroup.findMany({
      where: {
        advisorId: user.id,
        isLocked: true,
      },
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
      orderBy: { createdAt: "desc" },
    });
  } else {
    const canViewAll = isSuperAdmin(user);
    // Instructor (strictly scoped to their own taught tracks; Dept Head uses dedicated /dept-head/projects)
    [projects, advisorsList] = await Promise.all([
      prisma.projectGroup.findMany({
        where: !canViewAll && user.role === "INSTRUCTOR" ? { track: { instructorId: user.id } } : undefined,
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
  }

  return (
    <ProjectsDirectoryClientView
      userRole={user.role}
      userName={user.name}
      projects={projects}
      advisorsList={advisorsList}
    />
  );
}

