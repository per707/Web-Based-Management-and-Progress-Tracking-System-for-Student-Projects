import { getCurrentUser } from "@/lib/auth";
import { getMajorLabel, getProgramLevelLabel } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { ProfileSettingsClient } from "@/components/ProfileSettingsClient";
import { StudentSettingsClient } from "@/components/StudentSettingsClient";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (user.role === "STUDENT") {
    const [activeTerm, trackDetail] = await Promise.all([
      prisma.academicTerm.findFirst({
        where: { isActive: true },
        select: { academicYear: true, semester: true },
      }),
      user.enrolledTrackId
        ? prisma.courseTrack.findUnique({
            where: { id: user.enrolledTrackId },
            select: {
              level: true,
              majorName: true,
              term: {
                select: {
                  academicYear: true,
                  semester: true,
                  isActive: true,
                },
              },
              instructor: {
                select: { name: true },
              },
            },
          })
        : Promise.resolve(null),
    ]);

    const enrolledTrackLabel = trackDetail
      ? `${getProgramLevelLabel(trackDetail.level)} ${trackDetail.majorName}`
      : user.enrolledTrack
      ? `${getProgramLevelLabel(user.enrolledTrack.level)} ${user.enrolledTrack.majorName}`
      : user.majorCode
      ? getMajorLabel(user.majorCode)
      : null;

    const enrolledTerm = trackDetail?.term || user.enrolledTrack?.term || null;
    const enrolledTermLabel = enrolledTerm
      ? `ภาคเรียน ${enrolledTerm.semester}/${enrolledTerm.academicYear}`
      : null;

    const activeTermLabel = activeTerm
      ? `ภาคเรียน ${activeTerm.semester}/${activeTerm.academicYear}`
      : null;

    const hasLockedGroup = user.groupMemberships.some(
      (gm) => gm.group?.isLocked
    );

    return (
      <StudentSettingsClient
        initialName={user.name}
        username={user.username}
        studentCode={user.studentCode || null}
        email={user.email || null}
        emailVerifiedAt={
          user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null
        }
        programLevel={user.programLevel || null}
        majorCode={user.majorCode || null}
        entryYear={user.entryYear || null}
        classroom={user.classroom || null}
        initialAvatarUrl={user.avatarUrl || null}
        initialPhone={user.phone || ""}
        initialLineId={user.lineId || ""}
        enrolledTrackLabel={enrolledTrackLabel}
        enrolledTermLabel={enrolledTermLabel}
        enrolledTermIsActive={Boolean(enrolledTerm?.isActive)}
        instructorName={trackDetail?.instructor?.name || null}
        activeTermLabel={activeTermLabel}
        hasLockedGroup={hasLockedGroup}
      />
    );
  }

  return (
    <ProfileSettingsClient
      userName={user.name}
      username={user.username}
      email={user.email || null}
      userRole={user.role}
      isDepartmentHead={Boolean(user.isDepartmentHead)}
      initialAvatarUrl={user.avatarUrl || null}
      initialPhone={user.phone || ""}
      initialLineId={user.lineId || ""}
      initialSavedSignatureUrl={user.savedSignatureUrl || null}
      initialExpertise={user.expertise || ""}
      initialBio={user.bio || ""}
    />
  );
}
