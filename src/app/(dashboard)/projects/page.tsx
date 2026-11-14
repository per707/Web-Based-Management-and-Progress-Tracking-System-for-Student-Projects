import { getCurrentUser } from "@/lib/auth";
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
      },
      include: {
        advisor: true,
        members: { include: { user: true } },
        topicDefense: true,
        submissions: {
          select: {
            status: true,
            weekNumber: true,
            task: {
              select: {
                code: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  } else {
    // Instructor & Admin: all projects across department
    projects = await prisma.projectGroup.findMany({
      include: {
        advisor: true,
        members: { include: { user: true } },
        topicDefense: true,
        submissions: {
          select: {
            status: true,
            weekNumber: true,
            task: {
              select: {
                code: true,
              },
            },
          },
        },
      },
      orderBy: { projectCode: "asc" },
    });

    advisorsList = await prisma.user.findMany({
      where: { role: "ADVISOR" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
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

