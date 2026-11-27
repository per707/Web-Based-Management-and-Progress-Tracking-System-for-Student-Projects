ALTER TABLE "TopicDefense"
  ADD COLUMN IF NOT EXISTS "presentationLink" TEXT,
  ADD COLUMN IF NOT EXISTS "conditionLink" TEXT;
