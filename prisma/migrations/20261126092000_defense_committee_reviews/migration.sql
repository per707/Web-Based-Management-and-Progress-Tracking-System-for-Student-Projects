-- CreateTable
CREATE TABLE "DefenseCommitteeReview" (
    "id" TEXT NOT NULL,
    "defenseId" TEXT NOT NULL,
    "reviewerId" TEXT,
    "role" TEXT NOT NULL,
    "comment" TEXT,
    "hasCondition" BOOLEAN NOT NULL DEFAULT false,
    "conditionDetail" TEXT,
    "clearedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DefenseCommitteeReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DefenseCommitteeReview_defenseId_role_key" ON "DefenseCommitteeReview"("defenseId", "role");

-- CreateIndex
CREATE INDEX "DefenseCommitteeReview_defenseId_idx" ON "DefenseCommitteeReview"("defenseId");

-- CreateIndex
CREATE INDEX "DefenseCommitteeReview_reviewerId_idx" ON "DefenseCommitteeReview"("reviewerId");

-- AddForeignKey
ALTER TABLE "DefenseCommitteeReview" ADD CONSTRAINT "DefenseCommitteeReview_defenseId_fkey" FOREIGN KEY ("defenseId") REFERENCES "TopicDefense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DefenseCommitteeReview" ADD CONSTRAINT "DefenseCommitteeReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing committee comments & conditional requirements from TopicDefense
INSERT INTO "DefenseCommitteeReview" ("id", "defenseId", "reviewerId", "role", "comment", "hasCondition", "conditionDetail", "clearedAt", "createdAt", "updatedAt")
SELECT
  concat('dcr_adv_', td."id"),
  td."id",
  pg."advisorId",
  'ADVISOR',
  td."advisorExamComment",
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireAdvisorClearance" = true THEN true ELSE false END,
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireAdvisorClearance" = true THEN td."conditionNote" ELSE NULL END,
  td."advisorClearedAt",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "TopicDefense" td
JOIN "ProjectGroup" pg ON pg."id" = td."groupId"
WHERE td."advisorExamComment" IS NOT NULL
   OR (td."status" = 'CONDITIONAL_PASSED' AND td."requireAdvisorClearance" = true)
ON CONFLICT ("defenseId", "role") DO NOTHING;

INSERT INTO "DefenseCommitteeReview" ("id", "defenseId", "reviewerId", "role", "comment", "hasCondition", "conditionDetail", "clearedAt", "createdAt", "updatedAt")
SELECT
  concat('dcr_exp_', td."id"),
  td."id",
  td."expertId",
  'EXPERT',
  td."expertExamComment",
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireExpertClearance" = true THEN true ELSE false END,
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireExpertClearance" = true THEN td."conditionNote" ELSE NULL END,
  td."expertClearedAt",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "TopicDefense" td
WHERE td."expertExamComment" IS NOT NULL
   OR (td."status" = 'CONDITIONAL_PASSED' AND td."requireExpertClearance" = true)
ON CONFLICT ("defenseId", "role") DO NOTHING;

INSERT INTO "DefenseCommitteeReview" ("id", "defenseId", "reviewerId", "role", "comment", "hasCondition", "conditionDetail", "clearedAt", "createdAt", "updatedAt")
SELECT
  concat('dcr_inst_', td."id"),
  td."id",
  ct."instructorId",
  'INSTRUCTOR',
  td."instructorExamComment",
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireInstructorClearance" = true THEN true ELSE false END,
  CASE WHEN td."status" = 'CONDITIONAL_PASSED' AND td."requireInstructorClearance" = true THEN td."conditionNote" ELSE NULL END,
  td."instructorClearedAt",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "TopicDefense" td
JOIN "ProjectGroup" pg ON pg."id" = td."groupId"
LEFT JOIN "CourseTrack" ct ON ct."id" = pg."trackId"
WHERE td."instructorExamComment" IS NOT NULL
   OR (td."status" = 'CONDITIONAL_PASSED' AND td."requireInstructorClearance" = true)
ON CONFLICT ("defenseId", "role") DO NOTHING;
