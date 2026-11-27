import { getCurrentUser } from "@/lib/auth";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role === "STUDENT") {
    redirect("/dashboard");
  }

  return (
    <ProfileSettingsClient
      userName={user.name}
      userRole={user.role}
      isDepartmentHead={Boolean(user.isDepartmentHead)}
      initialSavedSignatureUrl={user.savedSignatureUrl || null}
      initialExpertise={user.expertise || ""}
      initialBio={user.bio || ""}
    />
  );
}
