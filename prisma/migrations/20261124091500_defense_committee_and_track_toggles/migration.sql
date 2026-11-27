-- Migration: Add defense open/close toggles on CourseTrack and 3-member committee comments/clearances on TopicDefense
-- Rollback SQL:
-- ALTER TABLE "CourseTrack" DROP COLUMN IF EXISTS "isTopicDefenseOpen", DROP COLUMN IF EXISTS "isFinalDefenseOpen";
-- ALTER TABLE "TopicDefense" DROP COLUMN IF EXISTS "advisorExamComment", DROP COLUMN IF EXISTS "instructorExamComment", DROP COLUMN IF EXISTS "expertExamComment", DROP COLUMN IF EXISTS "requireAdvisorClearance", DROP COLUMN IF EXISTS "advisorClearedAt", DROP COLUMN IF EXISTS "requireExpertClearance", DROP COLUMN IF EXISTS "expertClearedAt", DROP COLUMN IF EXISTS "requireInstructorClearance", DROP COLUMN IF EXISTS "instructorClearedAt";

ALTER TABLE "CourseTrack"
  ADD COLUMN IF NOT EXISTS "isTopicDefenseOpen" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "isFinalDefenseOpen" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "TopicDefense"
  ADD COLUMN IF NOT EXISTS "advisorExamComment" TEXT,
  ADD COLUMN IF NOT EXISTS "instructorExamComment" TEXT,
  ADD COLUMN IF NOT EXISTS "expertExamComment" TEXT,
  ADD COLUMN IF NOT EXISTS "requireAdvisorClearance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "advisorClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "requireExpertClearance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "expertClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "requireInstructorClearance" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "instructorClearedAt" TIMESTAMP(3);
