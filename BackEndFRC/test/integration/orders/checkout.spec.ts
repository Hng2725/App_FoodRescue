import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OrderRepository } from "../../../src/orders/repositories/order.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("transactional checkout", () => {
  let prisma: PrismaService;
  let repository: OrderRepository;
  let buyerId: string;
  let otherBuyerId: string;
  let storeId: string;
  let offerId: string;
  let cartId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({ data: { email: "checkout@example.com", displayName: "Checkout Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    const other = await prisma.user.create({ data: { email: "other-checkout@example.com", displayName: "Other Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    buyerId = buyer.id;
    otherBuyerId = other.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Checkout", displayName: "Checkout", contactEmail: "checkout-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "checkout-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Server title", originalPriceVnd: 50000, rescuePriceVnd: 20000, initialQuantity: 3, availableQuantity: 3, pickupStartAt: new Date(Date.now() + 60000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    offerId = offer.id;
    const cart = await prisma.cart.create({ data: { userId: buyer.id, storeId: store.id, items: { create: { offerId: offer.id, quantity: 2 } } } });
    cartId = cart.id;
    repository = new OrderRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("recalculates server prices after price updates, writes buyerId outbox event and replays idempotently", async () => {
    await prisma.offer.update({ where: { id: offerId }, data: { rescuePriceVnd: 22000 } });
    await expect(repository.checkout({ buyerId: otherBuyerId, cartId, idempotencyKey: "wrong-owner", requestFingerprint: "z".repeat(64), orderNumber: "FRC-WRONG", pickupCodeHash: "hash", pickupCodeLast4: "1234", now: new Date() })).rejects.toMatchObject({ code: "CART_EMPTY", status: 409 });

    const command = { buyerId, cartId, idempotencyKey: "checkout-key", requestFingerprint: "a".repeat(64), orderNumber: "FRC-CHECKOUT-1", pickupCodeHash: "hash", pickupCodeLast4: "1234", now: new Date() };
    const first = await repository.checkout(command);
    expect(first.order.buyerId).toBe(buyerId);
    expect(first.order.totalVnd).toBe(44000);
    expect(first.order.items[0]).toMatchObject({ offerTitleSnapshot: "Server title", unitPriceVnd: 22000, quantity: 2 });
    const event = await prisma.outboxEvent.findFirstOrThrow({ where: { aggregateId: first.order.id, eventType: "order.created" } });
    expect(event.payload).toEqual({ orderId: first.order.id, buyerId, storeId });

    const replay = await repository.checkout({ ...command, orderNumber: "SHOULD-NOT-BE-USED" });
    expect(replay.replayed).toBe(true);
    expect(replay.order.id).toBe(first.order.id);
    await expect(repository.checkout({ ...command, requestFingerprint: "b".repeat(64) })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 409 });
  });

  it("rolls back inventory reservations when offers do not share a pickup window", async () => {
    const now = Date.now();
    const offerEarly = await prisma.offer.create({ data: { storeId, title: "Early", originalPriceVnd: 30000, rescuePriceVnd: 15000, initialQuantity: 2, availableQuantity: 2, pickupStartAt: new Date(now + 60_000), pickupEndAt: new Date(now + 120_000), status: "PUBLISHED", publishAt: new Date() } });
    const offerLate = await prisma.offer.create({ data: { storeId, title: "Late", originalPriceVnd: 30000, rescuePriceVnd: 15000, initialQuantity: 2, availableQuantity: 2, pickupStartAt: new Date(now + 180_000), pickupEndAt: new Date(now + 240_000), status: "PUBLISHED", publishAt: new Date() } });
    const cart = await prisma.cart.create({ data: { userId: otherBuyerId, storeId, items: { create: [{ offerId: offerEarly.id, quantity: 1 }, { offerId: offerLate.id, quantity: 1 }] } } });

    await expect(repository.checkout({ buyerId: otherBuyerId, cartId: cart.id, idempotencyKey: "no-overlap", requestFingerprint: "c".repeat(64), orderNumber: "FRC-NO-OVERLAP", pickupCodeHash: "hash", pickupCodeLast4: "1234", now: new Date(now) })).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 409 });

    const [reloadedEarly, reloadedLate] = await Promise.all([
      prisma.offer.findUniqueOrThrow({ where: { id: offerEarly.id } }),
      prisma.offer.findUniqueOrThrow({ where: { id: offerLate.id } }),
    ]);
    expect(reloadedEarly).toMatchObject({ availableQuantity: 2, reservedQuantity: 0 });
    expect(reloadedLate).toMatchObject({ availableQuantity: 2, reservedQuantity: 0 });
  });

  it("reads historical rows stored in the physical studentId column via buyerId", async () => {
    const legacyId = "11111111-1111-4111-8111-111111111119";
    await prisma.$executeRaw`
      INSERT INTO "orders" (
        "id", "orderNumber", "studentId", "storeId", "idempotencyKey", "requestFingerprint",
        "subtotalVnd", "discountVnd", "totalVnd", "status", "pickupCodeHash", "pickupCodeLast4",
        "pickupWindowStartAt", "pickupWindowEndAt", "createdAt", "updatedAt"
      ) VALUES (
        ${legacyId}::uuid, 'FRC-LEGACY-1', ${otherBuyerId}::uuid, ${storeId}::uuid, 'legacy-key', ${"d".repeat(64)},
        20000, 10000, 10000, 'COMPLETED', 'hash', '9999',
        NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour', NOW(), NOW()
      )
    `;
    const fetched = await repository.getForBuyer(otherBuyerId, legacyId);
    expect(fetched?.buyerId).toBe(otherBuyerId);
    const page = await repository.listForBuyer(otherBuyerId);
    expect(page.items.map((item) => item.id)).toContain(legacyId);
  });
});
