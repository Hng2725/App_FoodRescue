ALTER TABLE "notifications" ADD COLUMN "dedupeKey" VARCHAR(180);
ALTER TABLE "outbox_events" ADD COLUMN "dedupeKey" VARCHAR(180), ADD COLUMN "processingStartedAt" TIMESTAMPTZ(3), ADD COLUMN "leaseExpiresAt" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "notifications_dedupeKey_key" ON "notifications"("dedupeKey");
CREATE UNIQUE INDEX "outbox_events_dedupeKey_key" ON "outbox_events"("dedupeKey");
CREATE INDEX "outbox_events_status_leaseExpiresAt_idx" ON "outbox_events"("status", "leaseExpiresAt");
