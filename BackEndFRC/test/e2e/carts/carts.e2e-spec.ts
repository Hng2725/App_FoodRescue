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
  let token: string;
  let offerA: string;
  let offerB: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "cart-e2e@campus.edu.vn", displayName: "Cart Student", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Cart E2E", displayName: "Cart E2E", contactEmail: "cart-e2e-merchant@campus.edu.vn" } });
    const stores = await Promise.all(["A", "B"].map((code) => prisma.store.create({ data: { merchantId: merchant.id, code, name: code, slug: `cart-${code.toLowerCase()}`, addressLine: "Campus", city: "HCM", status: "ACTIVE" } })));
    const createOffer = (storeId: string, title: string, availableQuantity: number) => prisma.offer.create({ data: { storeId, title, originalPriceVnd: 30000, rescuePriceVnd: 10000, initialQuantity: availableQuantity, availableQuantity, pickupStartAt: new Date(Date.now() + 1000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    [offerA, offerB] = (await Promise.all([createOffer(stores[0]!.id, "A meal", 1), createOffer(stores[1]!.id, "B meal", 2)])).map(({ id }) => id);
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const session = await prisma.refreshSession.create({ data: { userId: student.id, tokenHash: "cart-e2e-session", expiresAt: new Date(Date.now() + 3600000) } });
    token = await app.get(TokenService).issueAccessToken({ sub: student.id, sid: session.id, roles: ["STUDENT"] });
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("keeps one store, returns stock warnings and supports explicit clear", async () => {
    const cart = await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerA}`).set("Authorization", `Bearer ${token}`).send({ quantity: 2 }).expect(200);
    expect(cart.body.data.previewTotalVnd).toBe(20000);
    expect(cart.body.data.items[0].warnings).toContain("INSUFFICIENT_STOCK");
    await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerB}`).set("Authorization", `Bearer ${token}`).send({ quantity: 1 }).expect(409).expect(({ body }) => expect(body.error.code).toBe("CART_STORE_CONFLICT"));
    await request(app.getHttpServer()).delete("/api/v1/me/cart").set("Authorization", `Bearer ${token}`).expect(200);
    const switched = await request(app.getHttpServer()).put(`/api/v1/me/cart/items/${offerB}`).set("Authorization", `Bearer ${token}`).send({ quantity: 1 }).expect(200);
    expect(switched.body.data.items[0].offerId).toBe(offerB);
  });
});
