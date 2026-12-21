import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const schema = readFileSync(resolve("prisma/schema.prisma"), "utf8");
const migration = readFileSync(
  resolve("prisma/migrations/202610190001_initial/migration.sql"),
  "utf8",
);

describe("shared database contract", () => {
  it.each([
    "User",
    "Merchant",
    "MerchantMembership",
    "Store",
    "SubscriptionPlan",
    "Offer",
    "Order",
    "OrderItem",
    "AuditLog",
    "OutboxEvent",
  ])("defines the %s model", (model) => {
    expect(schema).toContain(`model ${model} {`);
  });

  it("keeps money in integer VND and protects inventory", () => {
    expect(schema).toContain("rescuePriceVnd");
    expect(schema).not.toMatch(/rescuePriceVnd\s+Float/);
    expect(migration).toContain('CONSTRAINT "offers_quantities_check"');
    expect(migration).toContain('CONSTRAINT "orders_amounts_check"');
  });

  it("enforces one active cart and one active merchant subscription", () => {
    expect(migration).toContain('CREATE UNIQUE INDEX "carts_one_active_per_user"');
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "merchant_subscriptions_one_active"',
    );
  });

  it("maps Order.buyerId to the physical studentId column and existing indexes", () => {
    expect(schema).toContain('buyerId             String               @map("studentId") @db.Uuid');
    expect(schema).toContain('map: "orders_studentId_fkey"');
    expect(schema).toContain('map: "orders_studentId_idempotencyKey_key"');
    expect(schema).toContain('map: "orders_studentId_status_createdAt_idx"');
  });
});
