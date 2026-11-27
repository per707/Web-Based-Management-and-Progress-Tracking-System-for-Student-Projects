-- Add rolling backup URL for the latest teacher-signed TK1 PDF (1 file per group)
ALTER TABLE "TopicDefense" ADD COLUMN "tk1SignedBackupUrl" TEXT;

-- Backfill existing locked groups so their current signed TK1 PDF is protected immediately
UPDATE "TopicDefense" td
SET "tk1SignedBackupUrl" = td."tk1FileUrl"
FROM "ProjectGroup" pg
WHERE td."groupId" = pg."id"
  AND pg."isLocked" = true
  AND td."tk1FileUrl" IS NOT NULL
  AND td."tk1SignedBackupUrl" IS NULL;
