import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OrderRepository } from "../../../src/orders/repositories/order.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("transactional checkout", () => {
  let prisma: PrismaService;
  let repository: OrderRepository;
  let studentId: string;
  let cartId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "checkout@campus.edu.vn", displayName: "Checkout", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    studentId = student.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Checkout", displayName: "Checkout", contactEmail: "checkout-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "checkout-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Server title", originalPriceVnd: 50000, rescuePriceVnd: 20000, initialQuantity: 3, availableQuantity: 3, pickupStartAt: new Date(Date.now() + 60000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    const cart = await prisma.cart.create({ data: { userId: student.id, storeId: store.id, items: { create: { offerId: offer.id, quantity: 2 } } } });
    cartId = cart.id;
    repository = new OrderRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("snapshots server prices and replays the same idempotent request", async () => {
    const command = { studentId, cartId, idempotencyKey: "checkout-key", requestFingerprint: "a".repeat(64), orderNumber: "FRC-CHECKOUT-1", pickupCodeHash: "hash", pickupCodeLast4: "1234", now: new Date() };
    const first = await repository.checkout(command);
    expect(first.order.totalVnd).toBe(40000);
    expect(first.order.items[0]).toMatchObject({ offerTitleSnapshot: "Server title", unitPriceVnd: 20000, quantity: 2 });
    const replay = await repository.checkout({ ...command, orderNumber: "SHOULD-NOT-BE-USED" });
    expect(replay.replayed).toBe(true);
    expect(replay.order.id).toBe(first.order.id);
    await expect(repository.checkout({ ...command, requestFingerprint: "b".repeat(64) })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  });
});
