import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("cart HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let buyerToken: string;
  let nonBuyerToken: string;
  let unverifiedToken: string;
  let offerA: string;
  let offerB: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({
      data: {
        email: "cart-buyer@example.com",
        displayName: "External Buyer",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "BUYER" } },
      },
    });
    const merchantOnly = await prisma.user.create({
      data: {
        email: "cart-merchant-only@example.com",
        displayName: "Merchant Only",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "MERCHANT" } },
      },
    });
    const unverifiedBuyer = await prisma.user.create({
      data: {
        email: "cart-unverified@example.com",
        displayName: "Unverified Buyer",
        status: "ACTIVE",
        emailVerifiedAt: null,
        roles: { create: { role: "BUYER" } },
      },
    });
    const merchant = await prisma.merchant.create({ data: { legalName: "Cart E2E", displayName: "Cart E2E", contactEmail: "cart-e2e-merchant@campus.edu.vn" } });
    const stores = await Promise.all(["A", "B"].map((code) => prisma.store.create({ data: { merchantId: merchant.id, code, name: `Store ${code}`, slug: `cart-${code.toLowerCase()}`, addressLine: "Campus", city: "HCM", status: "ACTIVE" } })));
    const createOffer = (storeId: string, title: string, availableQuantity: number) => prisma.offer.create({ data: { storeId, title, originalPriceVnd: 30000, rescuePriceVnd: 10000, initialQuantity: availableQuantity, availableQuantity, pickupStartAt: new Date(Date.now() + 1000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    [offerA, offerB] = (await Promise.all([createOffer(stores[0]!.id, "A meal", 1), createOffer(stores[1]!.id, "B meal", 2)])).map(({ id }) => id);
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, hash: string, role: "BUYER" | "MERCHANT") => {
      const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } });
      return tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] });
    };
    buyerToken = await issue(buyer.id, "cart-e2e-buyer", "BUYER");
    nonBuyerToken = await issue(merchantOnly.id, "cart-e2e-merchant", "MERCHANT");
    unverifiedToken = await issue(unverifiedBuyer.id, "cart-e2e-unverified", "BUYER");
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("enforces authentication, email verification and BUYER role", async () => {
    await request(app.getHttpServer()).get("/api/v1/me/cart").expect(401);
    await request(app.getHttpServer()).get("/api/v1/me/cart").set("Authorization", `Bearer ${unverifiedToken}`).expect(401);
    await request(app.getHttpServer()).get("/api/v1/me/cart").set("Authorization", `Bearer ${nonBuyerToken}`).expect(403);
    await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${nonBuyerToken}`).send({ quantity: 1 }).expect(403);
  });

  it("keeps one store, returns stock warnings, supports item update/remove and explicit clear", async () => {
    const cart = await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${buyerToken}`).send({ quantity: 2 }).expect(200);
    expect(cart.body.data.previewTotalVnd).toBe(20000);
    expect(cart.body.data.storeName).toBe("Store A");
    expect(cart.body.data.items[0].warnings).toContain("INSUFFICIENT_STOCK");
    await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerB}`).set("Authorization", `Bearer ${buyerToken}`).send({ quantity: 1 }).expect(409).expect(({ body }) => expect(body.error.code).toBe("CART_STORE_CONFLICT"));
    const fetched = await request(app.getHttpServer()).get("/api/v1/me/cart").set("Authorization", `Bearer ${buyerToken}`).expect(200);
    expect(fetched.body.data.items).toHaveLength(1);
    expect(fetched.body.data.items[0].offerId).toBe(offerA);
    const updated = await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${buyerToken}`).send({ quantity: 1 }).expect(200);
    expect(updated.body.data.items[0].warnings).toEqual([]);
    await request(app.getHttpServer()).delete(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${buyerToken}`).expect(200).expect(({ body }) => {
      expect(body.data.items).toEqual([]);
      expect(body.data.storeId).toBeNull();
    });
    await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${buyerToken}`).send({ quantity: 1 }).expect(200);
    await request(app.getHttpServer()).delete("/api/v1/me/cart").set("Authorization", `Bearer ${buyerToken}`).expect(200);
    const switched = await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerB}`).set("Authorization", `Bearer ${buyerToken}`).send({ quantity: 1 }).expect(200);
    expect(switched.body.data.items[0].offerId).toBe(offerB);
    expect(switched.body.data.storeName).toBe("Store B");
  });
});
