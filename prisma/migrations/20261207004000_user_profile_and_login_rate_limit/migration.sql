-- Rollback:
-- DROP TABLE IF EXISTS "LoginAttempt";
-- ALTER TABLE "User" DROP COLUMN IF EXISTS "avatarUrl", DROP COLUMN IF EXISTS "phone", DROP COLUMN IF EXISTS "lineId";

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "lineId" TEXT;

CREATE TABLE IF NOT EXISTS "LoginAttempt" (
  "id" TEXT NOT NULL,
  "identifier" TEXT NOT NULL,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LoginAttempt_identifier_createdAt_idx"
  ON "LoginAttempt"("identifier", "createdAt");

CREATE INDEX IF NOT EXISTS "LoginAttempt_ipAddress_createdAt_idx"
  ON "LoginAttempt"("ipAddress", "createdAt");

ALTER TABLE "LoginAttempt" ENABLE ROW LEVEL SECURITY;
