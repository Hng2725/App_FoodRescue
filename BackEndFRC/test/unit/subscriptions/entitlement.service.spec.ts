import { describe, expect, it, vi } from "vitest";
import { EntitlementService } from "../../../src/subscriptions/entitlement.service";
import { SubscriptionRepository } from "../../../src/subscriptions/repositories/subscription.repository";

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
    ["assertCanAddStaff", { branches: 0, staff: 5, dailyOffers: 0 }, { branches: 2, staff: 5, dailyOffers: 10 }],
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

  it("allows adding staff when usage is strictly below plan staffLimit (CRIT-03)", async () => {
    const repository = {
      getEntitlementSnapshot: vi.fn().mockResolvedValue({
        subscriptionId: "subscription-1",
        planCode: "DEMO",
        startsAt: new Date("2026-10-01T00:00:00.000Z"),
        endsAt: new Date("2026-11-01T00:00:00.000Z"),
        limits: { branches: 2, staff: 3, dailyOffers: 10 },
        usage: { branches: 1, staff: 2, dailyOffers: 2 },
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

  it("counts only published/sold-out/ended offers by publishAt for dailyOffers quota (CRIT-01)", async () => {
    const offerCount = vi.fn().mockResolvedValue(0);
    const prisma = {
      merchantSubscription: {
        findFirst: vi.fn().mockResolvedValue({
          id: "sub-1",
          startsAt: new Date("2026-10-01T00:00:00.000Z"),
          endsAt: new Date("2026-11-01T00:00:00.000Z"),
          plan: { code: "ONE", branchLimit: 1, staffLimit: 1, offerLimitPerDay: 1 },
        }),
      },
      store: { count: vi.fn().mockResolvedValue(1) },
      merchantMembership: { count: vi.fn().mockResolvedValue(0) },
      offer: { count: offerCount },
    };
    const repo = new SubscriptionRepository(prisma as never);
    const snapshot = await repo.getEntitlementSnapshot("merchant-1", new Date("2026-10-27T05:00:00.000Z"));
    expect(snapshot?.usage.dailyOffers).toBe(0);
    expect(offerCount).toHaveBeenCalledWith({
      where: {
        store: { merchantId: "merchant-1" },
        deletedAt: null,
        status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED"] },
        publishAt: { gte: expect.any(Date), lt: expect.any(Date) },
      },
    });
  });
});
