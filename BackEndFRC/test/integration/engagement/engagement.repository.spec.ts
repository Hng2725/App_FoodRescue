import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { EngagementRepository } from "../../../src/engagement/repositories/engagement.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("EngagementRepository", () => {
  let prisma: PrismaService;
  let repository: EngagementRepository;
  let studentId: string;
  let orderId: string;
  let storeId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "engagement@campus.edu.vn", displayName: "Reviewer", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    studentId = student.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Engagement", displayName: "Engagement", contactEmail: "engagement-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "engagement-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 1, availableQuantity: 0, pickupStartAt: new Date(Date.now() - 7200000), pickupEndAt: new Date(Date.now() - 3600000), status: "ENDED" } });
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-ENGAGEMENT", studentId, storeId, idempotencyKey: "engagement", requestFingerprint: "g".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, status: "COMPLETED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, completedAt: new Date(), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;
    repository = new EngagementRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("enforces one review per order and excludes hidden reviews publicly", async () => {
    const review = await repository.createReview(studentId, orderId, storeId, { rating: 5, comment: " Great " });
    await expect(repository.createReview(studentId, orderId, storeId, { rating: 4 })).rejects.toMatchObject({ code: "P2002" });
    expect(await repository.listStoreReviews(storeId)).toHaveLength(1);
    await prisma.review.update({ where: { id: review.id }, data: { isHidden: true } });
    expect(await repository.listStoreReviews(storeId)).toHaveLength(0);
  });
});
