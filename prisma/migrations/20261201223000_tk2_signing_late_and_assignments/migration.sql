-- Migration: 20261201223000_tk2_signing_late_and_assignments
-- Rollback guide (manual down SQL if needed):
--   1. DROP TABLE IF EXISTS "AssignmentSlotItem", "AssignmentSubmission", "AssignmentSlot", "CourseAssignment";
--   2. DROP INDEX IF EXISTS "Submission_signedBackupUrl_idx";
--   3. ALTER TABLE "Submission" DROP COLUMN IF EXISTS "isLate", DROP COLUMN IF EXISTS "signedBackupUrl", DROP COLUMN IF EXISTS "firstSubmittedAt";

-- 1. Extend Submission for TK2 digital signing backup and late-submission tracking
ALTER TABLE "Submission"
  ADD COLUMN IF NOT EXISTS "firstSubmittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "signedBackupUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "isLate" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Submission"
SET "firstSubmittedAt" = "submittedAt"
WHERE "firstSubmittedAt" IS NULL AND "submittedAt" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Submission_signedBackupUrl_idx"
  ON "Submission"("signedBackupUrl")
  WHERE "signedBackupUrl" IS NOT NULL;

-- 2. Create CourseAssignment, AssignmentSlot, AssignmentSubmission, AssignmentSlotItem
CREATE TABLE IF NOT EXISTS "CourseAssignment" (
  "id" TEXT NOT NULL,
  "trackId" TEXT NOT NULL,
  "createdById" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "dueDate" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CourseAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseAssignment_trackId_fkey"
    FOREIGN KEY ("trackId") REFERENCES "CourseTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CourseAssignment_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AssignmentSlot" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 1,
  "label" TEXT NOT NULL,
  "inputType" TEXT NOT NULL,
  "isRequired" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AssignmentSlot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AssignmentSlot_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "CourseAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AssignmentSubmission" (
  "id" TEXT NOT NULL,
  "assignmentId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "submittedById" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewComment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AssignmentSubmission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AssignmentSubmission_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "CourseAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AssignmentSubmission_groupId_fkey"
    FOREIGN KEY ("groupId") REFERENCES "ProjectGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AssignmentSubmission_submittedById_fkey"
    FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "AssignmentSubmission_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AssignmentSlotItem" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "slotId" TEXT NOT NULL,
  "filePath" TEXT,
  "fileName" TEXT,
  "fileSize" INTEGER,
  "fileType" TEXT,
  "linkUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AssignmentSlotItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AssignmentSlotItem_submissionId_fkey"
    FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AssignmentSlotItem_slotId_fkey"
    FOREIGN KEY ("slotId") REFERENCES "AssignmentSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 3. Indexes
CREATE INDEX IF NOT EXISTS "CourseAssignment_trackId_createdAt_idx"
  ON "CourseAssignment"("trackId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "CourseAssignment_createdById_idx"
  ON "CourseAssignment"("createdById");

CREATE INDEX IF NOT EXISTS "AssignmentSlot_assignmentId_sequence_idx"
  ON "AssignmentSlot"("assignmentId", "sequence");

CREATE UNIQUE INDEX IF NOT EXISTS "AssignmentSubmission_assignmentId_groupId_key"
  ON "AssignmentSubmission"("assignmentId", "groupId");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_assignmentId_status_idx"
  ON "AssignmentSubmission"("assignmentId", "status");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_groupId_status_idx"
  ON "AssignmentSubmission"("groupId", "status");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_submittedById_idx"
  ON "AssignmentSubmission"("submittedById");
CREATE INDEX IF NOT EXISTS "AssignmentSubmission_reviewedById_idx"
  ON "AssignmentSubmission"("reviewedById");

CREATE UNIQUE INDEX IF NOT EXISTS "AssignmentSlotItem_submissionId_slotId_key"
  ON "AssignmentSlotItem"("submissionId", "slotId");
CREATE INDEX IF NOT EXISTS "AssignmentSlotItem_slotId_idx"
  ON "AssignmentSlotItem"("slotId");
CREATE INDEX IF NOT EXISTS "AssignmentSlotItem_filePath_idx"
  ON "AssignmentSlotItem"("filePath")
  WHERE "filePath" IS NOT NULL;

-- 4. CHECK Constraints
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_assignment_slot_input_type') THEN
    ALTER TABLE "AssignmentSlot"
      ADD CONSTRAINT "chk_assignment_slot_input_type"
      CHECK ("inputType" IN ('PDF', 'IMAGE', 'LINK'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_assignment_submission_status') THEN
    ALTER TABLE "AssignmentSubmission"
      ADD CONSTRAINT "chk_assignment_submission_status"
      CHECK ("status" IN ('SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_assignment_slot_item_file_size') THEN
    ALTER TABLE "AssignmentSlotItem"
      ADD CONSTRAINT "chk_assignment_slot_item_file_size"
      CHECK ("fileSize" IS NULL OR ("fileSize" > 0 AND "fileSize" <= 26214400));
  END IF;
END $$;

-- 5. Enable Row Level Security (Supabase consistency)
ALTER TABLE "public"."CourseAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."AssignmentSlot" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."AssignmentSubmission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."AssignmentSlotItem" ENABLE ROW LEVEL SECURITY;
