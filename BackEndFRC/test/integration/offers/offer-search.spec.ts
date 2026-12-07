import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { OfferSearchService } from "../../../src/offers/offer-search.service";
import { OfferRepository } from "../../../src/offers/repositories/offer.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("offer discovery", () => {
  let prisma: PrismaService;
  let search: OfferSearchService;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const merchant = await prisma.merchant.create({ data: { legalName: "Search Merchant", displayName: "Search Merchant", contactEmail: "search@campus.edu.vn" } });
    const [near, far] = await Promise.all([
      prisma.store.create({ data: { merchantId: merchant.id, code: "NEAR", name: "Near", slug: "near-search", addressLine: "Campus", city: "Ho Chi Minh City", latitude: "10.762622", longitude: "106.660172", status: "ACTIVE" } }),
      prisma.store.create({ data: { merchantId: merchant.id, code: "FAR", name: "Far", slug: "far-search", addressLine: "Far", city: "Ho Chi Minh City", latitude: "10.900000", longitude: "106.900000", status: "ACTIVE" } }),
    ]);
    const allergen = await prisma.allergen.create({ data: { code: "PEANUT", name: "Peanut" } });
    const pickupStartAt = new Date(Date.now() + 60 * 60 * 1000);
    const pickupEndAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    await prisma.offer.create({ data: { storeId: near.id, title: "Rice meal", originalPriceVnd: 40000, rescuePriceVnd: 20000, initialQuantity: 3, availableQuantity: 3, pickupStartAt, pickupEndAt, publishAt: new Date(), status: "PUBLISHED" } });
    await prisma.offer.create({ data: { storeId: near.id, title: "Peanut meal", originalPriceVnd: 40000, rescuePriceVnd: 18000, initialQuantity: 3, availableQuantity: 3, pickupStartAt, pickupEndAt, publishAt: new Date(), status: "PUBLISHED", allergens: { create: { allergenId: allergen.id } } } });
    await prisma.offer.create({ data: { storeId: far.id, title: "Far meal", originalPriceVnd: 40000, rescuePriceVnd: 15000, initialQuantity: 3, availableQuantity: 3, pickupStartAt, pickupEndAt, publishAt: new Date(), status: "PUBLISHED" } });
    search = new OfferSearchService(new OfferRepository(prisma));
  });

  afterAll(async () => prisma.$disconnect());

  it("filters by radius and excluded allergens with stable cursor pagination", async () => {
    const allergen = await prisma.allergen.findUniqueOrThrow({ where: { code: "PEANUT" } });
    const page = await search.search({ latitude: 10.762622, longitude: 106.660172, radiusKm: 3, excludeAllergenIds: [allergen.id], limit: 1 });
    expect(page.items.map(({ title }) => title)).toEqual(["Rice meal"]);
    expect(page.items[0]!.distanceKm).toBeLessThan(0.01);
    expect(page.nextCursor).toBeNull();
  });
});
