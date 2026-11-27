-- Unlock APPENDIX ("ส่วนประกอบเล่ม") tasks from waiting on Chapter 5 (CH5) approval.
-- Keep requiresTopicDefense = true so they unlock immediately after passing Topic Defense.
UPDATE "DeliverableTask" AS dt
SET
  "isSequentialPrerequisite" = false,
  "prerequisiteTaskId" = NULL,
  "updatedAt" = CURRENT_TIMESTAMP
FROM "TaskCategory" AS tc
WHERE dt."categoryId" = tc."id"
  AND tc."code" = 'APPENDIX';
