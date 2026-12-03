-- Migration: 20261127141500_audit_indexes_and_constraints
-- Rollback guide (manual down SQL if needed):
--   1. DROP CONSTRAINT IF EXISTS "chk_project_group_status", "chk_topic_defense_status", "chk_topic_defense_tk1_status",
--      "chk_topic_defense_expert_status", "chk_group_member_role", "chk_group_member_status",
--      "chk_feedback_action", "chk_feedback_reviewer_tier", "chk_course_track_level", "chk_course_track_total_weeks";
--   2. ALTER TABLE "TopicDefense" DROP CONSTRAINT IF EXISTS "TopicDefense_tk1InstructorApprovedById_fkey",
--      DROP CONSTRAINT IF EXISTS "TopicDefense_tk1DeptHeadApprovedById_fkey";
--   3. DROP INDEX IF EXISTS "Submission_filePath_idx", "User_savedSignatureUrl_idx",
--      "TopicDefense_tk1FileUrl_idx", "TopicDefense_tk1SignedBackupUrl_idx",
--      "TopicDefense_presentationUrl_idx", "TopicDefense_conditionFile_idx",
--      "Feedback_reviewerId_createdAt_idx", "User_role_programLevel_majorCode_studentCode_idx",
--      "ProjectGroup_advisorId_updatedAt_idx", "ProjectGroup_trackId_isLocked_updatedAt_idx",
--      "ProjectGroup_createdAt_idx", "ProjectGroup_projectCode_prefix_idx",
--      "Announcement_isPinned_createdAt_idx", "Announcement_authorId_isPinned_createdAt_idx";
--   4. Recreate dropped redundant/old indexes if reverting schema.

-- 1. Drop redundant and sort-mismatched indexes
DROP INDEX IF EXISTS "DefenseCommitteeReview_defenseId_idx";
DROP INDEX IF EXISTS "WeeklyTk2Schedule_trackId_idx";
DROP INDEX IF EXISTS "TopicDefense_status_idx";
DROP INDEX IF EXISTS "TopicDefense_expertId_idx";
DROP INDEX IF EXISTS "Feedback_reviewerId_idx";
DROP INDEX IF EXISTS "Announcement_isPinned_createdAt_idx";
DROP INDEX IF EXISTS "Announcement_authorId_idx";

-- 2. Partial & composite B-Tree indexes for file lookups, dashboards, pagination, and prefix search
CREATE INDEX IF NOT EXISTS "Submission_filePath_idx"
  ON "Submission"("filePath")
  WHERE "filePath" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "User_savedSignatureUrl_idx"
  ON "User"("savedSignatureUrl")
  WHERE "savedSignatureUrl" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "TopicDefense_tk1FileUrl_idx"
  ON "TopicDefense"("tk1FileUrl")
  WHERE "tk1FileUrl" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "TopicDefense_tk1SignedBackupUrl_idx"
  ON "TopicDefense"("tk1SignedBackupUrl")
  WHERE "tk1SignedBackupUrl" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "TopicDefense_presentationUrl_idx"
  ON "TopicDefense"("presentationUrl")
  WHERE "presentationUrl" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "TopicDefense_conditionFile_idx"
  ON "TopicDefense"("conditionFile")
  WHERE "conditionFile" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Feedback_reviewerId_createdAt_idx"
  ON "Feedback"("reviewerId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "User_role_programLevel_majorCode_studentCode_idx"
  ON "User"("role", "programLevel", "majorCode", "studentCode");

CREATE INDEX IF NOT EXISTS "ProjectGroup_advisorId_updatedAt_idx"
  ON "ProjectGroup"("advisorId", "updatedAt" DESC);

CREATE INDEX IF NOT EXISTS "ProjectGroup_trackId_isLocked_updatedAt_idx"
  ON "ProjectGroup"("trackId", "isLocked", "updatedAt");

CREATE INDEX IF NOT EXISTS "ProjectGroup_createdAt_idx"
  ON "ProjectGroup"("createdAt" DESC);

CREATE INDEX IF NOT EXISTS "ProjectGroup_projectCode_prefix_idx"
  ON "ProjectGroup"("projectCode" text_pattern_ops);

CREATE INDEX IF NOT EXISTS "Announcement_isPinned_createdAt_idx"
  ON "Announcement"("isPinned" DESC, "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "Announcement_authorId_isPinned_createdAt_idx"
  ON "Announcement"("authorId", "isPinned" DESC, "createdAt" DESC);

-- 3. Clean up any orphaned approver references on TopicDefense before adding foreign keys
UPDATE "TopicDefense" td
SET "tk1InstructorApprovedById" = NULL
WHERE "tk1InstructorApprovedById" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = td."tk1InstructorApprovedById");

UPDATE "TopicDefense" td
SET "tk1DeptHeadApprovedById" = NULL
WHERE "tk1DeptHeadApprovedById" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."id" = td."tk1DeptHeadApprovedById");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TopicDefense_tk1InstructorApprovedById_fkey') THEN
    ALTER TABLE "TopicDefense"
      ADD CONSTRAINT "TopicDefense_tk1InstructorApprovedById_fkey"
      FOREIGN KEY ("tk1InstructorApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TopicDefense_tk1DeptHeadApprovedById_fkey') THEN
    ALTER TABLE "TopicDefense"
      ADD CONSTRAINT "TopicDefense_tk1DeptHeadApprovedById_fkey"
      FOREIGN KEY ("tk1DeptHeadApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. Database-level CHECK constraints for domain integrity
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_project_group_status') THEN
    ALTER TABLE "ProjectGroup"
      ADD CONSTRAINT "chk_project_group_status"
      CHECK ("status" IN (
        'FORMING', 'PENDING_ADVISOR', 'ADVISOR_ACCEPTED',
        'TOPIC_DEFENSE_REQUESTED', 'TOPIC_DEFENSE_SCHEDULED', 'TOPIC_DEFENSE_PASSED',
        'TOPIC_DEFENSE_REVISION', 'FINAL_DEFENSE_REQUESTED', 'FINAL_DEFENSE_PASSED'
      ));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_topic_defense_status') THEN
    ALTER TABLE "TopicDefense"
      ADD CONSTRAINT "chk_topic_defense_status"
      CHECK ("status" IN (
        'WAITING_TK1', 'READY_FOR_SCHEDULE', 'WAITING_EXPERT',
        'EXPERT_PENDING', 'EXPERT_ACCEPTED', 'INSTRUCTOR_REQUESTED',
        'SCHEDULED', 'IN_PROGRESS', 'PASSED', 'CONDITIONAL_PASSED',
        'REVISION_REQUIRED', 'MISSED'
      ));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_topic_defense_tk1_status') THEN
    ALTER TABLE "TopicDefense"
      ADD CONSTRAINT "chk_topic_defense_tk1_status"
      CHECK ("tk1Status" IN (
        'NOT_SUBMITTED', 'PENDING_INSTRUCTOR', 'INSTRUCTOR_APPROVED',
        'CHANGES_REQUESTED_INSTRUCTOR', 'PENDING_DEPT_HEAD',
        'CHANGES_REQUESTED_DEPT_HEAD', 'APPROVED'
      ));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_topic_defense_expert_status') THEN
    ALTER TABLE "TopicDefense"
      ADD CONSTRAINT "chk_topic_defense_expert_status"
      CHECK ("expertStatus" IN ('NONE', 'PENDING', 'ACCEPTED', 'REJECTED'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_group_member_role') THEN
    ALTER TABLE "GroupMember"
      ADD CONSTRAINT "chk_group_member_role"
      CHECK ("roleInGroup" IN ('LEADER', 'MEMBER'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_group_member_status') THEN
    ALTER TABLE "GroupMember"
      ADD CONSTRAINT "chk_group_member_status"
      CHECK ("status" IN ('PENDING', 'ACCEPTED', 'REJECTED'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_action') THEN
    ALTER TABLE "Feedback"
      ADD CONSTRAINT "chk_feedback_action"
      CHECK ("action" IN ('APPROVE', 'REQUEST_CHANGES', 'UNDO_APPROVAL'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_reviewer_tier') THEN
    ALTER TABLE "Feedback"
      ADD CONSTRAINT "chk_feedback_reviewer_tier"
      CHECK ("reviewerTier" IN (1, 2));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_course_track_level') THEN
    ALTER TABLE "CourseTrack"
      ADD CONSTRAINT "chk_course_track_level"
      CHECK ("level" IN ('PVC', 'PVS'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_course_track_total_weeks') THEN
    ALTER TABLE "CourseTrack"
      ADD CONSTRAINT "chk_course_track_total_weeks"
      CHECK ("totalWeeks" > 0 AND "totalWeeks" <= 30);
  END IF;
END $$;
