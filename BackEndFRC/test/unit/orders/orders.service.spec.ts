import { describe, expect, it, vi } from "vitest";
import { OrderPolicyService } from "../../../src/orders/order-policy.service";
import { OrdersService } from "../../../src/orders/orders.service";

const rawOrder = {
  id: "order-1",
  orderNumber: "FRC-1",
  buyerId: "buyer-1",
  storeId: "store-1",
  idempotencyKey: "secret-idem-key",
  requestFingerprint: "a".repeat(64),
  subtotalVnd: 20000,
  discountVnd: 0,
  totalVnd: 20000,
  status: "READY_FOR_PICKUP" as const,
  pickupCodeHash: "argon2-hash",
  pickupCodeLast4: "4321",
  pickupWindowStartAt: new Date(Date.now() - 3_600_000),
  pickupWindowEndAt: new Date(Date.now() + 3_600_000),
  expiresAt: new Date(Date.now() + 3_600_000),
};

describe("OrdersService", () => {
  it("strips pickupCodeHash, idempotencyKey and requestFingerprint from returned orders", async () => {
    const repo = {
      getForBuyer: vi.fn().mockResolvedValue(rawOrder),
      getById: vi.fn().mockResolvedValue(rawOrder),
    };
    const access = { requireStoreAccess: vi.fn().mockResolvedValue({ kind: "MEMBERSHIP" }) };
    const service = new OrdersService(repo as never, {} as never, {} as never, access as never, new OrderPolicyService());

    const buyerView = await service.get("buyer-1", "order-1");
    expect(buyerView).not.toHaveProperty("pickupCodeHash");
    expect(buyerView).not.toHaveProperty("idempotencyKey");
    expect(buyerView).not.toHaveProperty("requestFingerprint");

    const storeView = await service.getStoreOrder("staff-1", "store-1", "order-1");
    expect(storeView).not.toHaveProperty("pickupCodeHash");
    expect(storeView).not.toHaveProperty("idempotencyKey");
    expect(storeView).not.toHaveProperty("requestFingerprint");
  });

  it("rejects merchant status transitions on orders whose pickup window has expired", async () => {
    const expiredOrder = { ...rawOrder, expiresAt: new Date(Date.now() - 1000) };
    const repo = { getById: vi.fn().mockResolvedValue(expiredOrder), transition: vi.fn() };
    const access = { requireStoreAccess: vi.fn().mockResolvedValue({ kind: "MEMBERSHIP" }) };
    const service = new OrdersService(repo as never, {} as never, {} as never, access as never, new OrderPolicyService());

    await expect(service.changeByMerchant("staff-1", "store-1", "order-1", { action: "COMPLETE", pickupCode: "654321" }))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 409 });
    expect(repo.transition).not.toHaveBeenCalled();
  });
});
