-- Normalize existing addresses before enforcing case-insensitive uniqueness.
UPDATE "users"
SET "email" = LOWER(BTRIM("email"));

CREATE UNIQUE INDEX "users_email_lower_key"
ON "users" (LOWER("email"));

ALTER TABLE "refresh_sessions"
ADD COLUMN "familyId" UUID,
ADD COLUMN "replacedBySessionId" UUID,
ADD COLUMN "reuseDetectedAt" TIMESTAMPTZ(3);

UPDATE "refresh_sessions"
SET "familyId" = "id";

ALTER TABLE "refresh_sessions"
ALTER COLUMN "familyId" SET NOT NULL;

CREATE UNIQUE INDEX "refresh_sessions_replacedBySessionId_key"
ON "refresh_sessions"("replacedBySessionId");

CREATE INDEX "refresh_sessions_familyId_idx"
ON "refresh_sessions"("familyId");

ALTER TABLE "refresh_sessions"
ADD CONSTRAINT "refresh_sessions_replacedBySessionId_fkey"
FOREIGN KEY ("replacedBySessionId") REFERENCES "refresh_sessions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
