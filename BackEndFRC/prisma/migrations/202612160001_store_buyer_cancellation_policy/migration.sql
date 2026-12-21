ALTER TABLE "stores"
  ADD COLUMN "buyerCancellationCutoffMinutes" INTEGER,
  ADD CONSTRAINT "stores_buyer_cancellation_cutoff_minutes_check"
    CHECK ("buyerCancellationCutoffMinutes" BETWEEN 0 AND 1440);

ALTER TABLE "orders"
  ADD COLUMN "buyerCancellationDeadlineAt" TIMESTAMPTZ(3);

WITH legacy_policy AS (
  SELECT COALESCE((
    SELECT CASE
      WHEN jsonb_typeof("value") = 'number' AND ("value" #>> '{}') ~ '^[0-9]{1,4}$'
      THEN CASE WHEN ("value" #>> '{}')::integer BETWEEN 0 AND 1440 THEN ("value" #>> '{}')::integer END
    END
    FROM "system_settings"
    WHERE "key" = 'order.cancellation_cutoff_minutes'
  ), 30) AS minutes
), store_defaults AS (
  UPDATE "stores"
  SET "buyerCancellationCutoffMinutes" = legacy_policy.minutes
  FROM legacy_policy
  WHERE legacy_policy.minutes <> 30 AND "stores"."deletedAt" IS NULL
)
UPDATE "orders"
SET "buyerCancellationDeadlineAt" = "pickupWindowStartAt" - make_interval(mins => legacy_policy.minutes)
FROM legacy_policy;
