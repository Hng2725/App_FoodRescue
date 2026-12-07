ALTER TABLE "orders" ADD COLUMN "requestFingerprint" CHAR(64);
UPDATE "orders" SET "requestFingerprint" = encode(sha256(("studentId"::text || ':' || "idempotencyKey")::bytea), 'hex') WHERE "requestFingerprint" IS NULL;
ALTER TABLE "orders" ALTER COLUMN "requestFingerprint" SET NOT NULL;
