import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { EngagementRepository } from "../../../src/engagement/repositories/engagement.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("EngagementRepository", () => {
  let prisma: PrismaService;
  let repository: EngagementRepository;
  let buyerId: string;
  let orderId: string;
  let storeId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({ data: { email: "engagement@example.com", displayName: "Reviewer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    buyerId = buyer.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Engagement", displayName: "Engagement", contactEmail: "engagement-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "engagement-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 1, availableQuantity: 0, pickupStartAt: new Date(Date.now() - 7200000), pickupEndAt: new Date(Date.now() - 3600000), status: "ENDED" } });
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-ENGAGEMENT", buyerId, storeId, idempotencyKey: "engagement", requestFingerprint: "g".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, status: "COMPLETED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, completedAt: new Date(), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;
    repository = new EngagementRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("enforces one review per order even concurrently and excludes hidden reviews publicly", async () => {
    const attempts = await Promise.allSettled([
      repository.createReview(buyerId, orderId, storeId, { rating: 5, comment: " Great " }),
      repository.createReview(buyerId, orderId, storeId, { rating: 4, comment: " Duplicate " }),
    ]);
    expect(attempts.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === "rejected")).toHaveLength(1);
    const created = (attempts.find(({ status }) => status === "fulfilled") as PromiseFulfilledResult<{ id: string }>).value;
    const publicList = await repository.listStoreReviews(storeId);
    expect(publicList.items).toHaveLength(1);
    expect(publicList.nextCursor).toBeNull();
    await prisma.review.update({ where: { id: created.id }, data: { isHidden: true } });
    expect((await repository.listStoreReviews(storeId)).items).toHaveLength(0);
  });
});
