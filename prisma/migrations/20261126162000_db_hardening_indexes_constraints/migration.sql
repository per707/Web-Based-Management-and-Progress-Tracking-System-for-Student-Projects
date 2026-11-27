-- Migration: 20261126162000_db_hardening_indexes_constraints
-- Rollback guide (manual down SQL if needed):
--   1. DROP INDEX IF EXISTS "idx_group_member_one_accepted_per_user", "idx_topic_defense_tk1_pending", "idx_submission_pending_queue";
--   2. ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "chk_user_role";
--   3. ALTER TABLE "Submission" DROP CONSTRAINT IF EXISTS "chk_submission_status", DROP CONSTRAINT IF EXISTS "chk_submission_week_range", DROP CONSTRAINT IF EXISTS "chk_submission_file_size_positive";
--   4. ALTER TABLE "WeeklyTk2Schedule" DROP CONSTRAINT IF EXISTS "chk_weekly_schedule_date_order";
--   5. ALTER TABLE "DefenseCommitteeReview" DROP CONSTRAINT IF EXISTS "chk_committee_review_role";
--   6. Drop added composite/FK indexes and restore previous FK delete rules / NOT NULL if required.

-- 1. Remove unsafe plaintext default password on User
ALTER TABLE "User" ALTER COLUMN "password" DROP DEFAULT;

-- 2. Preserve audit/announcement history when User or Schedule is deleted (SET NULL)
ALTER TABLE "Feedback" ALTER COLUMN "reviewerId" DROP NOT NULL;
ALTER TABLE "Feedback" DROP CONSTRAINT IF EXISTS "Feedback_reviewerId_fkey";
ALTER TABLE "Feedback"
  ADD CONSTRAINT "Feedback_reviewerId_fkey"
  FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Announcement" ALTER COLUMN "authorId" DROP NOT NULL;
ALTER TABLE "Announcement" DROP CONSTRAINT IF EXISTS "Announcement_authorId_fkey";
ALTER TABLE "Announcement"
  ADD CONSTRAINT "Announcement_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Submission" DROP CONSTRAINT IF EXISTS "Submission_weeklyScheduleId_fkey";
ALTER TABLE "Submission"
  ADD CONSTRAINT "Submission_weeklyScheduleId_fkey"
  FOREIGN KEY ("weeklyScheduleId") REFERENCES "WeeklyTk2Schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Replace single/ascending indexes with exact sort-aligned composite indexes
DROP INDEX IF EXISTS "Feedback_submissionId_idx";
DROP INDEX IF EXISTS "Notification_userId_isRead_createdAt_idx";

CREATE INDEX IF NOT EXISTS "ProjectGroup_advisorId_status_idx"
  ON "ProjectGroup"("advisorId", "status");

CREATE INDEX IF NOT EXISTS "TopicDefense_status_scheduledDate_idx"
  ON "TopicDefense"("status", "scheduledDate");

CREATE INDEX IF NOT EXISTS "TopicDefense_expertId_expertStatus_idx"
  ON "TopicDefense"("expertId", "expertStatus");

CREATE INDEX IF NOT EXISTS "DeliverableTask_categoryId_sequence_idx"
  ON "DeliverableTask"("categoryId", "sequence");

CREATE INDEX IF NOT EXISTS "DeliverableTask_prerequisiteTaskId_idx"
  ON "DeliverableTask"("prerequisiteTaskId");

CREATE INDEX IF NOT EXISTS "Submission_taskId_idx"
  ON "Submission"("taskId");

CREATE INDEX IF NOT EXISTS "Submission_weeklyScheduleId_idx"
  ON "Submission"("weeklyScheduleId");

CREATE INDEX IF NOT EXISTS "Feedback_submissionId_createdAt_idx"
  ON "Feedback"("submissionId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "Announcement_authorId_idx"
  ON "Announcement"("authorId");

CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx"
  ON "Notification"("userId", "isRead", "createdAt" DESC);

-- 4. PostgreSQL Partial Unique & Narrow Queue Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "idx_group_member_one_accepted_per_user"
  ON "GroupMember"("userId")
  WHERE "status" = 'ACCEPTED';

CREATE INDEX IF NOT EXISTS "idx_topic_defense_tk1_pending"
  ON "TopicDefense"("tk1Status", "tk1SubmittedAt")
  WHERE "tk1Status" IN ('PENDING_INSTRUCTOR', 'PENDING_DEPT_HEAD');

CREATE INDEX IF NOT EXISTS "idx_submission_pending_queue"
  ON "Submission"("status", "submittedAt" ASC)
  WHERE "status" IN ('SUBMITTED_TIER1', 'SUBMITTED_TIER2');

-- 5. Database-level CHECK Constraints for Data Integrity
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_role') THEN
    ALTER TABLE "User"
      ADD CONSTRAINT "chk_user_role"
      CHECK ("role" IN ('STUDENT', 'ADVISOR', 'INSTRUCTOR', 'ADMIN'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submission_status') THEN
    ALTER TABLE "Submission"
      ADD CONSTRAINT "chk_submission_status"
      CHECK ("status" IN (
        'DRAFT', 'SUBMITTED_TIER1', 'CHANGES_REQUESTED_TIER1',
        'SUBMITTED_TIER2', 'CHANGES_REQUESTED_TIER2', 'APPROVED', 'MISSED'
      ));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submission_week_range') THEN
    ALTER TABLE "Submission"
      ADD CONSTRAINT "chk_submission_week_range"
      CHECK ("weekNumber" >= 0 AND "weekNumber" <= 30);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_submission_file_size_positive') THEN
    ALTER TABLE "Submission"
      ADD CONSTRAINT "chk_submission_file_size_positive"
      CHECK ("fileSize" IS NULL OR ("fileSize" > 0 AND "fileSize" <= 26214400));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_weekly_schedule_date_order') THEN
    ALTER TABLE "WeeklyTk2Schedule"
      ADD CONSTRAINT "chk_weekly_schedule_date_order"
      CHECK ("endDate" >= "startDate");
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_committee_review_role') THEN
    ALTER TABLE "DefenseCommitteeReview"
      ADD CONSTRAINT "chk_committee_review_role"
      CHECK ("role" IN ('ADVISOR', 'EXPERT', 'INSTRUCTOR'));
  END IF;
END $$;
