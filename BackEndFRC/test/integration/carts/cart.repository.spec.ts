import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { CartRepository } from "../../../src/carts/repositories/cart.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("CartRepository", () => {
  let prisma: PrismaService;
  let repository: CartRepository;
  let userId: string;
  let offerId: string;
  let storeId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const user = await prisma.user.create({ data: { email: "cart-repo@campus.edu.vn", displayName: "Cart", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    userId = user.id;
    const merchant = await prisma.merchant.create({ data: { legalName: "Cart Merchant", displayName: "Cart Merchant", contactEmail: "cart@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "cart-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Cart meal", originalPriceVnd: 30000, rescuePriceVnd: 15000, initialQuantity: 5, availableQuantity: 5, pickupStartAt: new Date(Date.now() + 1000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    offerId = offer.id;
    repository = new CartRepository(prisma);
  });

  afterAll(async () => prisma.$disconnect());

  it("serializes concurrent first-item creation into one active cart", async () => {
    await Promise.all([repository.setItem(userId, offerId, storeId, 1), repository.setItem(userId, offerId, storeId, 2)]);
    expect(await prisma.cart.count({ where: { userId, status: "ACTIVE" } })).toBe(1);
    expect(await prisma.cartItem.count()).toBe(1);
  });
});
