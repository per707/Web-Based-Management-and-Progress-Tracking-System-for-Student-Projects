import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadChaptersWorkspaceData } from "@/lib/chaptersLoader";
import { ChaptersClientView } from "@/components/ChaptersClientView";

export default async function ChaptersHubPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { activeGroup, chapters } = await loadChaptersWorkspaceData(user);

  const revisionChapter = chapters.find(
    (c) =>
      c.taskStatus.status === "CHANGES_REQUESTED_TIER1" ||
      c.taskStatus.status === "CHANGES_REQUESTED_TIER2"
  );
  const nextActiveChapter = chapters.find(
    (c) => c.taskStatus.isUnlocked && c.taskStatus.status !== "APPROVED"
  );
  const initialCode =
    revisionChapter?.task.code ||
    nextActiveChapter?.task.code ||
    chapters[0]?.task.code ||
    "CH1";

  return (
    <ChaptersClientView
      chapters={chapters}
      groupId={activeGroup?.id || ""}
      userRole={user.role}
      initialCode={initialCode}
    />
  );
}
