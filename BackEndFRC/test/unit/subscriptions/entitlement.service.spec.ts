import { describe, expect, it, vi } from "vitest";
import { EntitlementService } from "../../../src/subscriptions/entitlement.service";

describe("EntitlementService", () => {
  it("treats the subscription as inactive at the exact endsAt boundary", async () => {
    const endsAt = new Date("2026-11-01T00:00:00.000Z");
    const repository = {
      getEntitlementSnapshot: vi.fn().mockResolvedValue(null),
    };
    const service = new EntitlementService(repository as never);

    await expect(service.get("merchant-1", endsAt)).resolves.toMatchObject({
      active: false,
      limits: { branches: 0, staff: 0, dailyOffers: 0 },
    });
    expect(repository.getEntitlementSnapshot).toHaveBeenCalledWith(
      "merchant-1",
      endsAt,
    );
  });

  it.each([
    ["assertCanAddStore", { branches: 2, staff: 0, dailyOffers: 0 }, { branches: 2, staff: 5, dailyOffers: 10 }],
    ["assertCanPublishOffer", { branches: 0, staff: 0, dailyOffers: 10 }, { branches: 2, staff: 5, dailyOffers: 10 }],
  ] as const)("%s rejects usage at its plan limit", async (method, usage, limits) => {
    const repository = {
      getEntitlementSnapshot: vi.fn().mockResolvedValue({
        subscriptionId: "subscription-1",
        planCode: "DEMO",
        startsAt: new Date("2026-10-01T00:00:00.000Z"),
        endsAt: new Date("2026-11-01T00:00:00.000Z"),
        limits,
        usage,
      }),
    };
    const service = new EntitlementService(repository as never);

    await expect(
      service[method]("merchant-1", new Date("2026-10-27T00:00:00.000Z")),
    ).rejects.toMatchObject({ code: "PLAN_LIMIT_REACHED", status: 409 });
  });

  it("allows adding staff without a staff count cap while subscription is active", async () => {
    const repository = {
      getEntitlementSnapshot: vi.fn().mockResolvedValue({
        subscriptionId: "subscription-1",
        planCode: "DEMO",
        startsAt: new Date("2026-10-01T00:00:00.000Z"),
        endsAt: new Date("2026-11-01T00:00:00.000Z"),
        limits: { branches: 2, staff: 0, dailyOffers: 10 },
        usage: { branches: 1, staff: 25, dailyOffers: 2 },
      }),
    };
    const service = new EntitlementService(repository as never);

    await expect(
      service.assertCanAddStaff("merchant-1", new Date("2026-10-27T00:00:00.000Z")),
    ).resolves.toMatchObject({ active: true, planCode: "DEMO" });
  });

  it("rejects adding staff when subscription is inactive", async () => {
    const repository = {
      getEntitlementSnapshot: vi.fn().mockResolvedValue(null),
    };
    const service = new EntitlementService(repository as never);

    await expect(
      service.assertCanAddStaff("merchant-1", new Date("2026-10-27T00:00:00.000Z")),
    ).rejects.toMatchObject({ code: "PLAN_LIMIT_REACHED", status: 409 });
  });
});
