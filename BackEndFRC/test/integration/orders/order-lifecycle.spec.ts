import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OutboxHandlerRegistry } from "../../../src/notifications/outbox/outbox-handler.registry";
import { OutboxWorkerService } from "../../../src/notifications/outbox/outbox-worker.service";
import { NotificationRepository } from "../../../src/notifications/repositories/notification.repository";
import { OrderRepository } from "../../../src/orders/repositories/order.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("order lifecycle repository", () => {
  let prisma: PrismaService;
  let repository: OrderRepository;
  let buyerId: string;
  let storeId: string;
  let orderId: string;
  let offerId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({ data: { email: "lifecycle@example.com", displayName: "Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    buyerId = buyer.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Lifecycle", displayName: "Lifecycle", contactEmail: "lifecycle-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "lifecycle-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Reserved meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 2, availableQuantity: 0, reservedQuantity: 2, pickupStartAt: new Date(Date.now() + 3600000), pickupEndAt: new Date(Date.now() + 7200000), status: "PUBLISHED", publishAt: new Date() } });
    offerId = offer.id;
    const order = await prisma.order.create({ data: { orderNumber: "FRC-LIFECYCLE", buyerId: buyer.id, storeId: store.id, idempotencyKey: "lifecycle", requestFingerprint: "l".repeat(64), subtotalVnd: 40000, discountVnd: 20000, totalVnd: 20000, status: "CONFIRMED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: new Date(Date.now() + 3600000), pickupWindowEndAt: new Date(Date.now() + 7200000), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 2, lineTotalVnd: 20000 } } } });
    orderId = order.id;
    repository = new OrderRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("releases reserved inventory exactly once under concurrent cancellation and emits buyerId", async () => {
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
    const events = await prisma.outboxEvent.findMany({ where: { aggregateId: orderId, eventType: "order.status.updated" } });
    expect(events).toHaveLength(1);
    expect(events[0]!.payload).toEqual({ orderId, storeId, buyerId, from: "CONFIRMED", to: "CANCELLED" });
  });

  it("paginates buyer and store orders stably even with identical timestamps", async () => {
    const sharedCreatedAt = new Date("2026-12-10T10:00:00.000Z");
    const sharedPickupStart = new Date("2026-12-10T12:00:00.000Z");
    const sharedPickupEnd = new Date("2026-12-10T14:00:00.000Z");
    await Promise.all([1, 2, 3].map((index) => prisma.order.create({
      data: {
        orderNumber: `FRC-PAGE-${index}`,
        buyerId,
        storeId,
        idempotencyKey: `page-${index}`,
        requestFingerprint: `${index}`.repeat(64),
        subtotalVnd: 20000,
        discountVnd: 10000,
        totalVnd: 10000,
        status: "PENDING",
        pickupCodeHash: "hash",
        pickupCodeLast4: "1234",
        pickupWindowStartAt: sharedPickupStart,
        pickupWindowEndAt: sharedPickupEnd,
        createdAt: sharedCreatedAt,
      },
    })));
    const buyerPage1 = await repository.listForBuyer(buyerId, undefined, 2);
    expect(buyerPage1.items).toHaveLength(2);
    expect(buyerPage1.nextCursor).toBe(buyerPage1.items[1]!.id);
    const buyerPage2 = await repository.listForBuyer(buyerId, buyerPage1.nextCursor!, 2);
    expect(buyerPage2.items).toHaveLength(2);
    expect(new Set([...buyerPage1.items, ...buyerPage2.items].map((item) => item.id)).size).toBe(4);

    const storePage1 = await repository.listForStore(storeId, undefined, 2);
    expect(storePage1.items).toHaveLength(2);
    const storePage2 = await repository.listForStore(storeId, storePage1.nextCursor!, 2);
    expect(new Set([...storePage1.items, ...storePage2.items].map((item) => item.id)).size).toBe(4);
  });

  it("delivers order.created and order.status.updated events through OutboxWorker into buyer notifications and store realtime", async () => {
    await prisma.outboxEvent.deleteMany();
    await prisma.notification.deleteMany();
    const notifyOffer = await prisma.offer.create({
      data: {
        storeId,
        title: "Outbox Meal",
        originalPriceVnd: 30000,
        rescuePriceVnd: 15000,
        initialQuantity: 3,
        availableQuantity: 3,
        pickupStartAt: new Date(Date.now() + 3_600_000),
        pickupEndAt: new Date(Date.now() + 7_200_000),
        status: "PUBLISHED",
        publishAt: new Date(),
      },
    });
    const cart = await prisma.cart.create({
      data: { userId: buyerId, storeId, items: { create: { offerId: notifyOffer.id, quantity: 1 } } },
    });

    const placed = await repository.checkout({
      buyerId,
      cartId: cart.id,
      idempotencyKey: "outbox-e2e-flow",
      requestFingerprint: "n".repeat(64),
      orderNumber: "FRC-OUTBOX-FLOW",
      pickupCodeHash: "hash",
      pickupCodeLast4: "5678",
      now: new Date(),
    });
    await repository.transition({
      orderId: placed.order.id,
      from: ["PENDING"],
      to: "CONFIRMED",
      now: new Date(),
    });
    await repository.transition({
      orderId: placed.order.id,
      from: ["CONFIRMED"],
      to: "READY_FOR_PICKUP",
      now: new Date(),
    });

    const publishToUser = vi.fn().mockResolvedValue(undefined);
    const publishToStore = vi.fn().mockResolvedValue(undefined);
    const notifications = new NotificationRepository(prisma);
    const registry = new OutboxHandlerRegistry(
      notifications,
      { async send() { return {}; } },
      { publishToUser, publishToStore },
      { async isOnline() { return true; } },
    );
    const worker = new OutboxWorkerService(notifications, registry);

    expect(await worker.runBatch(10)).toEqual({ claimed: 3, processed: 3, failed: 0 });
    expect(await worker.runBatch(10)).toEqual({ claimed: 0, processed: 0, failed: 0 });

    const inbox = await prisma.notification.findMany({
      where: { userId: buyerId },
      orderBy: { createdAt: "asc" },
    });
    expect(inbox.map((item) => item.type)).toEqual([
      "order.created",
      "order.status.updated",
      "order.status.updated",
    ]);
    expect(inbox[2]?.data).toMatchObject({ orderId: placed.order.id, storeId, to: "READY_FOR_PICKUP" });
    expect(publishToStore).toHaveBeenCalledWith(storeId, "order.created", { orderId: placed.order.id, storeId });
    expect(publishToStore).toHaveBeenCalledWith(storeId, "order.status.updated", {
      orderId: placed.order.id,
      storeId,
      from: "CONFIRMED",
      to: "READY_FOR_PICKUP",
    });
    expect(publishToUser).toHaveBeenCalledTimes(3);
  });
});
