ALTER TABLE "carts" ADD COLUMN "storeId" UUID;

UPDATE "carts" AS c
SET "storeId" = source."storeId"
FROM (
  SELECT ci."cartId", MIN(o."storeId"::text)::uuid AS "storeId"
  FROM "cart_items" ci
  JOIN "offers" o ON o."id" = ci."offerId"
  GROUP BY ci."cartId"
  HAVING COUNT(DISTINCT o."storeId") = 1
) AS source
WHERE source."cartId" = c."id";

CREATE INDEX "carts_storeId_status_idx" ON "carts"("storeId", "status");
CREATE UNIQUE INDEX "carts_one_active_per_user_idx" ON "carts"("userId") WHERE "status" = 'ACTIVE';

ALTER TABLE "carts"
ADD CONSTRAINT "carts_storeId_fkey"
FOREIGN KEY ("storeId") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;
