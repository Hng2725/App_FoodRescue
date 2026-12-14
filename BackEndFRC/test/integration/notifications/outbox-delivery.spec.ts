import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OutboxHandlerRegistry } from "../../../src/notifications/outbox/outbox-handler.registry";
import { OutboxWorkerService } from "../../../src/notifications/outbox/outbox-worker.service";
import { NotificationRepository } from "../../../src/notifications/repositories/notification.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("durable outbox delivery", () => {
  let prisma: PrismaService;
  let repository: NotificationRepository;
  let userId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    userId = (await prisma.user.create({ data: { email: "outbox@campus.edu.vn", displayName: "Outbox", status: "ACTIVE", emailVerifiedAt: new Date() } })).id;
    repository = new NotificationRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("lets racing workers claim an event once and reclaims an expired lease", async () => {
    const event = await prisma.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: "order", eventType: "order.created", payload: { studentId: userId } } });
    const claims = (await Promise.all([repository.claimBatch(1), repository.claimBatch(1)])).flat();
    expect(claims.filter(({ id }) => id === event.id)).toHaveLength(1);
    await prisma.outboxEvent.update({ where: { id: event.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    const [reclaimed] = await repository.claimBatch(1);
    expect(reclaimed?.id).toBe(event.id);
    expect(await repository.markProcessed(claims[0]!, new Date())).toEqual({ count: 0 });
    expect(await repository.markProcessed(reclaimed!, new Date())).toEqual({ count: 1 });
  });

  it("deduplicates visible notification creation after a worker crash", async () => {
    const input = { userId, type: "order.created", title: "Order", body: "Created", dedupeKey: "event:visible" };
    const first = await repository.createVisibleNotification(input);
    const replay = await repository.createVisibleNotification(input);
    expect(replay.id).toBe(first.id);
    expect(await prisma.notification.count({ where: { dedupeKey: input.dedupeKey } })).toBe(1);
  });

  it("delivers buyerId and legacy studentId events once after a push retry", async () => {
    const other = await prisma.user.create({ data: { email: "other@outbox.test", displayName: "Other", status: "ACTIVE", emailVerifiedAt: new Date() } });
    const orderId = crypto.randomUUID();
    const modern = await prisma.outboxEvent.create({ data: {
      aggregateType: "Order", aggregateId: orderId, eventType: "order.created", payload: { orderId, buyerId: userId, studentId: other.id },
    } });
    const legacy = await prisma.outboxEvent.create({ data: {
      aggregateType: "Order", aggregateId: orderId, eventType: "order.status.updated", payload: { orderId, studentId: userId, to: "READY_FOR_PICKUP" },
    } });
    await prisma.outboxEvent.create({ data: {
      aggregateType: "Order", aggregateId: orderId, eventType: "order.created", payload: { userId: crypto.randomUUID() },
    } });
    await repository.registerDevice(userId, "live-token-for-outbox", "ANDROID");
    let first = true;
    const registry = new OutboxHandlerRegistry(repository, {
      async send() {
        if (first) { first = false; throw new Error("Retry push delivery"); }
        return {};
      },
    }, { async publishToUser() {}, async publishToStore() {} }, { async isOnline() { return false; } });
    const worker = new OutboxWorkerService(repository, registry);
    expect(await worker.runBatch()).toEqual({ claimed: 3, processed: 2, failed: 1 });
    await prisma.outboxEvent.updateMany({ where: { status: "PENDING" }, data: { availableAt: new Date(0) } });
    expect(await worker.runBatch()).toEqual({ claimed: 1, processed: 1, failed: 0 });
    const notes = await prisma.notification.findMany({ where: { dedupeKey: { in: [modern, legacy].map(event => `${event.id}:in-app:${userId}`) } } });
    expect(notes.map(note => [note.userId, note.type]).sort()).toEqual([
      [userId, "order.created"], [userId, "order.status.updated"],
    ]);
    expect(await prisma.notification.count({ where: { userId: other.id } })).toBe(0);
  });

  it("delivers subscription activation to verified merchant owners only", async () => {
    const staff = await prisma.user.create({ data: { email: "staff@outbox.test", displayName: "Staff", status: "ACTIVE", emailVerifiedAt: new Date() } });
    const merchant = await prisma.merchant.create({ data: {
      legalName: "Outbox Shop", displayName: "Outbox Shop", contactEmail: "shop@outbox.test",
      memberships: { create: [{ userId, role: "OWNER" }, { userId: staff.id, role: "MANAGER" }] },
    } });
    const subscriptionId = crypto.randomUUID();
    const event = await prisma.outboxEvent.create({ data: {
      aggregateType: "MerchantSubscription", aggregateId: subscriptionId, eventType: "subscription.activated",
      payload: { merchantId: merchant.id, subscriptionId },
    } });
    const registry = new OutboxHandlerRegistry(repository, { async send() { return {}; } },
      { async publishToUser() {}, async publishToStore() {} }, { async isOnline() { return false; } });
    const worker = new OutboxWorkerService(repository, registry);
    expect(await worker.runBatch()).toEqual({ claimed: 1, processed: 1, failed: 0 });
    expect(await prisma.notification.findMany({ where: { type: event.eventType }, select: { userId: true } })).toEqual([{ userId }]);
  });
});
