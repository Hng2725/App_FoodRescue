import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OrderRepository } from "../../../src/orders/repositories/order.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("order lifecycle repository", () => {
  let prisma: PrismaService;
  let repository: OrderRepository;
  let orderId: string;
  let offerId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "lifecycle@campus.edu.vn", displayName: "Student", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Lifecycle", displayName: "Lifecycle", contactEmail: "lifecycle-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "lifecycle-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Reserved meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 2, availableQuantity: 0, reservedQuantity: 2, pickupStartAt: new Date(Date.now() + 3600000), pickupEndAt: new Date(Date.now() + 7200000), status: "PUBLISHED", publishAt: new Date() } });
    offerId = offer.id;
    const order = await prisma.order.create({ data: { orderNumber: "FRC-LIFECYCLE", studentId: student.id, storeId: store.id, idempotencyKey: "lifecycle", requestFingerprint: "l".repeat(64), subtotalVnd: 40000, discountVnd: 20000, totalVnd: 20000, status: "CONFIRMED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: new Date(Date.now() + 3600000), pickupWindowEndAt: new Date(Date.now() + 7200000), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 2, lineTotalVnd: 20000 } } } });
    orderId = order.id;
    repository = new OrderRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("releases reserved inventory exactly once under concurrent cancellation", async () => {
    const now = new Date();
    const results = await Promise.allSettled([
      repository.transition({ orderId, from: ["CONFIRMED"], to: "CANCELLED", now, reason: "Closed", releaseInventory: true }),
      repository.transition({ orderId, from: ["CONFIRMED"], to: "CANCELLED", now, reason: "Closed", releaseInventory: true }),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(results.filter(({ status }) => status === "rejected")).toHaveLength(1);
    const offer = await prisma.offer.findUniqueOrThrow({ where: { id: offerId } });
    expect(offer).toMatchObject({ availableQuantity: 2, reservedQuantity: 0 });
    expect(await prisma.orderStatusHistory.count({ where: { orderId, toStatus: "CANCELLED" } })).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { aggregateId: orderId, eventType: "order.status.updated" } })).toBe(1);
  });
});
