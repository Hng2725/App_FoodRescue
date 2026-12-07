import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { TemporalJobsService } from "../../../src/jobs/temporal-jobs.service";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("temporal catch-up jobs", () => {
  let prisma: PrismaService;
  beforeAll(async () => { prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl })); await prisma.$connect(); await resetTestDatabase(prisma, databaseUrl); });
  afterAll(async () => prisma.$disconnect());
  it("expires subscriptions/offers at the exact boundary in bounded idempotent batches", async () => {
    const merchant = await prisma.merchant.create({ data: { legalName: "Jobs", displayName: "Jobs", contactEmail: "jobs@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "jobs-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const now = new Date("2026-10-27T10:00:00Z");
    await prisma.offer.create({ data: { storeId: store.id, title: "Expired", originalPriceVnd: 2, rescuePriceVnd: 1, initialQuantity: 1, availableQuantity: 1, pickupStartAt: new Date(now.getTime() - 1000), pickupEndAt: now, status: "PUBLISHED", publishAt: new Date(now.getTime() - 2000) } });
    const plan = await prisma.subscriptionPlan.create({ data: { code: "JOBS", name: "Jobs", priceVnd: 0, durationDays: 1, branchLimit: 1, staffLimit: 1, offerLimitPerDay: 1 } });
    await prisma.merchantSubscription.create({ data: { merchantId: merchant.id, planId: plan.id, status: "ACTIVE", startsAt: new Date(now.getTime() - 86400000), endsAt: now } });
    const jobs = new TemporalJobsService(prisma, { expireOrder: vi.fn() } as never);
    expect(await jobs.catchUp(now, 10)).toMatchObject({ offers: 1, subscriptions: 1 });
    expect(await jobs.catchUp(now, 10)).toMatchObject({ offers: 0, subscriptions: 0 });
  });
});
