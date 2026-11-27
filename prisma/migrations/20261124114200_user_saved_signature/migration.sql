-- Migration: Add savedSignatureUrl on User for reusable electronic PDF signatures
-- Rollback SQL:
-- ALTER TABLE "User" DROP COLUMN IF EXISTS "savedSignatureUrl";

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "savedSignatureUrl" TEXT;
