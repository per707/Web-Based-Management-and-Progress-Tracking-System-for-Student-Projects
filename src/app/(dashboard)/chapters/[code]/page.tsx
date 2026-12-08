import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadChaptersWorkspaceData } from "@/lib/chaptersLoader";
import { ChaptersClientView } from "@/components/ChaptersClientView";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function ChapterPage({ params }: PageProps) {
  const { code } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { activeGroup, chapters } = await loadChaptersWorkspaceData(user);

  const matched = chapters.find((c) => c.task.code === code);
  if (!matched) return notFound();

  return (
    <ChaptersClientView
      key={code}
      chapters={chapters}
      groupId={activeGroup?.id || ""}
      userRole={user.role}
      initialCode={code}
    />
  );
}
