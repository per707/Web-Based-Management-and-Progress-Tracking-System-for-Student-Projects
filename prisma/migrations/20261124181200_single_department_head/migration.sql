-- Guarantee at the database level that at most ONE user can hold the Department Head position at any time.
-- Rollback: DROP INDEX IF EXISTS "User_single_department_head_idx";

CREATE UNIQUE INDEX IF NOT EXISTS "User_single_department_head_idx"
ON "User" ("isDepartmentHead")
WHERE "isDepartmentHead" = true;
