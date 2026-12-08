-- Migration: 20261206233000_student_registration_otp_and_class_codes
-- Purpose: Add Student Self-Registration via @utc.ac.th OTP, MOE curriculum codes, CourseTrack class join codes, and per-term student enrollment isolation.
--
-- ROLLBACK GUIDE (run manually if you ever need to revert this migration):
--   DROP TABLE IF EXISTS "EmailOtpVerification";
--   DROP INDEX IF EXISTS "CourseTrack_joinCode_key";
--   ALTER TABLE "CourseTrack"
--     DROP COLUMN IF EXISTS "isRegistrationOpen",
--     DROP COLUMN IF EXISTS "joinCode",
--     DROP COLUMN IF EXISTS "curriculumCode";
--   ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_enrolledTrackId_fkey";
--   DROP INDEX IF EXISTS "User_enrolledTrackId_idx";
--   DROP INDEX IF EXISTS "User_email_lower_key";
--   ALTER TABLE "User"
--     DROP COLUMN IF EXISTS "emailVerifiedAt",
--     DROP COLUMN IF EXISTS "enrolledTrackId",
--     DROP COLUMN IF EXISTS "classroom",
--     DROP COLUMN IF EXISTS "entryYear";

-- 1. Extend User table for 11-digit student ID metadata, term enrollment, and verified institutional email
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "entryYear" TEXT,
  ADD COLUMN IF NOT EXISTS "classroom" TEXT,
  ADD COLUMN IF NOT EXISTS "enrolledTrackId" TEXT,
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);

-- 2. Extend CourseTrack table for editable MOE curriculum codes and classroom join codes
ALTER TABLE "CourseTrack"
  ADD COLUMN IF NOT EXISTS "curriculumCode" TEXT,
  ADD COLUMN IF NOT EXISTS "joinCode" TEXT,
  ADD COLUMN IF NOT EXISTS "isRegistrationOpen" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS "CourseTrack_joinCode_key"
  ON "CourseTrack"("joinCode");

-- 3. Foreign key & indexes on User
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'User_enrolledTrackId_fkey'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT "User_enrolledTrackId_fkey"
      FOREIGN KEY ("enrolledTrackId")
      REFERENCES "CourseTrack"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "User_enrolledTrackId_idx"
  ON "User"("enrolledTrackId");

CREATE UNIQUE INDEX IF NOT EXISTS "User_email_lower_key"
  ON "User"(LOWER("email"))
  WHERE "email" IS NOT NULL;

-- 4. Backfill default MOE curriculum codes, updated IT major name, and unique join codes for existing CourseTracks
UPDATE "CourseTrack"
SET
  "curriculumCode" = COALESCE("curriculumCode", '21909'),
  "joinCode" = COALESCE("joinCode", 'PVC-' || UPPER(SUBSTRING(md5("id"), 1, 5)))
WHERE "code" = 'PVC_ALL';

UPDATE "CourseTrack"
SET
  "curriculumCode" = COALESCE("curriculumCode", '31901'),
  "majorName" = CASE
    WHEN "majorName" = 'เทคโนโลยีคอมพิวเตอร์' THEN 'เทคโนโลยีสารสนเทศ'
    ELSE "majorName"
  END,
  "joinCode" = COALESCE("joinCode", 'IT-' || UPPER(SUBSTRING(md5("id"), 1, 5)))
WHERE "code" = 'PVS_TECH';

UPDATE "CourseTrack"
SET
  "curriculumCode" = COALESCE("curriculumCode", '31903'),
  "joinCode" = COALESCE("joinCode", 'PROG-' || UPPER(SUBSTRING(md5("id"), 1, 5)))
WHERE "code" = 'PVS_PROG';

UPDATE "CourseTrack"
SET
  "curriculumCode" = COALESCE("curriculumCode", '31905'),
  "joinCode" = COALESCE("joinCode", 'GAME-' || UPPER(SUBSTRING(md5("id"), 1, 5)))
WHERE "code" = 'PVS_GAME';

UPDATE "CourseTrack"
SET
  "curriculumCode" = COALESCE("curriculumCode", '31908'),
  "joinCode" = COALESCE("joinCode", 'NET-' || UPPER(SUBSTRING(md5("id"), 1, 5)))
WHERE "code" = 'PVS_NET';

-- Fallback unique joinCode for any custom track codes
UPDATE "CourseTrack"
SET "joinCode" = UPPER(SUBSTRING(md5("id"), 1, 8))
WHERE "joinCode" IS NULL;

-- 5. Backfill existing students into their active term's matching CourseTrack
UPDATE "User" u
SET "enrolledTrackId" = ct."id"
FROM "CourseTrack" ct
JOIN "AcademicTerm" t ON ct."termId" = t."id"
WHERE t."isActive" = true
  AND u."role" = 'STUDENT'
  AND u."enrolledTrackId" IS NULL
  AND u."majorCode" = ct."code";

-- 6. Create EmailOtpVerification table for hashed 6-digit OTP registration and password reset
CREATE TABLE IF NOT EXISTS "EmailOtpVerification" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "studentCode" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "trackId" TEXT,
  "otpHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "requestIp" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "EmailOtpVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmailOtpVerification_purpose_check" CHECK ("purpose" IN ('REGISTER', 'RESET_PASSWORD')),
  CONSTRAINT "EmailOtpVerification_attempts_check" CHECK ("attempts" >= 0)
);

CREATE INDEX IF NOT EXISTS "EmailOtpVerification_email_purpose_createdAt_idx"
  ON "EmailOtpVerification"("email", "purpose", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "EmailOtpVerification_requestIp_createdAt_idx"
  ON "EmailOtpVerification"("requestIp", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "EmailOtpVerification_expiresAt_idx"
  ON "EmailOtpVerification"("expiresAt");

-- 7. Enable Row Level Security (Supabase Direct Access Guard; Prisma connects via service role)
ALTER TABLE "EmailOtpVerification" ENABLE ROW LEVEL SECURITY;
