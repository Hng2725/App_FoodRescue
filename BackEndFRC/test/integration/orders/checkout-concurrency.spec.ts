import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OrderRepository } from "../../../src/orders/repositories/order.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("checkout final-unit concurrency", () => {
  let prisma: PrismaService;
  let repository: OrderRepository;
  let storeId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const merchant = await prisma.merchant.create({ data: { legalName: "Race", displayName: "Race", contactEmail: "race@campus.edu.vn" } });
    storeId = (await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "race-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } })).id;
    repository = new OrderRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("allows exactly one checkout and never makes stock negative", async () => {
    for (let round = 0; round < 20; round += 1) {
      const offer = await prisma.offer.create({ data: { storeId, title: `Final meal ${round}`, originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 1, availableQuantity: 1, pickupStartAt: new Date(Date.now() + 60000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
      const users = await Promise.all([0, 1].map((index) => prisma.user.create({ data: { email: `race-${round}-${index}@campus.edu.vn`, displayName: "Race", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } })));
      const carts = await Promise.all(users.map((user) => prisma.cart.create({ data: { userId: user.id, storeId, items: { create: { offerId: offer.id, quantity: 1 } } } })));
      const results = await Promise.allSettled(users.map((user, index) => repository.checkout({ studentId: user.id, cartId: carts[index]!.id, idempotencyKey: `race-${round}`, requestFingerprint: `${index}`.repeat(64), orderNumber: `FRC-RACE-${round}-${index}`, pickupCodeHash: "hash", pickupCodeLast4: "1234", now: new Date() })));
      expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(results.filter(({ status }) => status === "rejected")).toHaveLength(1);
      const stock = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
      expect(stock.availableQuantity).toBe(0);
      expect(stock.reservedQuantity).toBe(1);
    }
  }, 30_000);
});
