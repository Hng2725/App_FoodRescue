import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { SubscriptionRepository } from "../../../src/subscriptions/repositories/subscription.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("subscription payment activation", () => {
  let prisma: PrismaService;
  let repository: SubscriptionRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new SubscriptionRepository(prisma);
  });
  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("allows exactly one Admin decision when approvals race", async () => {
    const admin = await prisma.user.create({
      data: { email: "subscription-admin@campus.edu.vn", displayName: "Admin" },
    });
    const merchant = await prisma.merchant.create({
      data: {
        legalName: "Subscription Merchant",
        displayName: "Subscription Merchant",
        contactEmail: "subscription@campus.edu.vn",
      },
    });
    const plan = await prisma.subscriptionPlan.create({
      data: {
        code: "PAID",
        name: "Paid",
        priceVnd: 100_000,
        durationDays: 30,
        branchLimit: 3,
        staffLimit: 10,
        offerLimitPerDay: 30,
      },
    });
    const payment = await prisma.subscriptionPayment.create({
      data: {
        merchantId: merchant.id,
        planId: plan.id,
        amountVnd: plan.priceVnd,
        provider: "bank-transfer",
      },
    });
    const now = new Date("2026-10-27T00:00:00.000Z");

    const results = await Promise.allSettled([
      repository.reviewPayment({
        paymentId: payment.id,
        reviewerId: admin.id,
        decision: "APPROVED",
        now,
      }),
      repository.reviewPayment({
        paymentId: payment.id,
        reviewerId: admin.id,
        decision: "APPROVED",
        now,
      }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    await expect(
      prisma.merchantSubscription.count({ where: { merchantId: merchant.id } }),
    ).resolves.toBe(1);
    await expect(
      prisma.outboxEvent.count({ where: { eventType: "subscription.activated" } }),
    ).resolves.toBe(1);
  });
});
