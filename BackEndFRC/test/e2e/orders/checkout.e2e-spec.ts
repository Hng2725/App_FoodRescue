import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("checkout HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let externalBuyerToken: string;
  let merchantBuyerToken: string;
  let merchantOnlyToken: string;
  let externalBuyerId: string;
  let cartId: string;
  let storeId: string;
  let offerId: string;
  let merchantCartId: string;
  let secondCartId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const externalBuyer = await prisma.user.create({
      data: { email: "external.buyer@example.com", displayName: "External Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } },
    });
    externalBuyerId = externalBuyer.id;
    const merchantBuyer = await prisma.user.create({
      data: { email: "merchant.buyer@example.com", displayName: "Merchant Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: [{ role: "MERCHANT" }, { role: "BUYER" }] } },
    });
    const merchantOnly = await prisma.user.create({
      data: { email: "merchant.only@example.com", displayName: "Merchant Only", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } },
    });
    const merchant = await prisma.merchant.create({ data: { legalName: "Checkout E2E", displayName: "Checkout E2E", contactEmail: "checkout-e2e-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "checkout-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Checkout meal", originalPriceVnd: 40000, rescuePriceVnd: 15000, initialQuantity: 5, availableQuantity: 5, pickupStartAt: new Date(Date.now() + 20 * 60000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    storeId = store.id;
    offerId = offer.id;
    cartId = (await prisma.cart.create({ data: { userId: externalBuyer.id, storeId: store.id, items: { create: { offerId: offer.id, quantity: 1 } } } })).id;
    merchantCartId = (await prisma.cart.create({ data: { userId: merchantBuyer.id, storeId: store.id, items: { create: { offerId: offer.id, quantity: 1 } } } })).id;
    secondCartId = "22222222-2222-4222-8222-222222222222";
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, hash: string, roles: Array<"BUYER" | "MERCHANT">) => {
      const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } });
      return tokens.issueAccessToken({ sub: userId, sid: session.id, roles });
    };
    externalBuyerToken = await issue(externalBuyer.id, "checkout-e2e-ext", ["BUYER"]);
    merchantBuyerToken = await issue(merchantBuyer.id, "checkout-e2e-mb", ["MERCHANT", "BUYER"]);
    merchantOnlyToken = await issue(merchantOnly.id, "checkout-e2e-mo", ["MERCHANT"]);
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("allows external-email and merchant+buyer accounts, enforces idempotency and isolates ownership", async () => {
    await request(app.getHttpServer()).post("/api/v1/orders").send({ cartId }).expect(401);
    await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${merchantOnlyToken}`).set("Idempotency-Key", "denied-key").send({ cartId }).expect(403);
    await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${externalBuyerToken}`).send({ cartId }).expect(400);

    const created = await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${externalBuyerToken}`).set("Idempotency-Key", "checkout-e2e-key").send({ cartId }).expect(201);
    expect(created.body.data.buyerId).toBe(externalBuyerId);
    expect(created.body.data.pickupCode).toMatch(/^\d{6}$/);
    expect(created.body.data.pickupCodeHash).toBeUndefined();

    const replay = await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${externalBuyerToken}`).set("Idempotency-Key", "checkout-e2e-key").send({ cartId }).expect(201);
    expect(replay.body.data.id).toBe(created.body.data.id);
    expect(replay.body.data.pickupCode).toBeUndefined();

    await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${externalBuyerToken}`).set("Idempotency-Key", "checkout-e2e-key").send({ cartId: secondCartId }).expect(409).expect(({ body }) => expect(body.error.code).toBe("IDEMPOTENCY_CONFLICT"));

    const merchantOrder = await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${merchantBuyerToken}`).set("Idempotency-Key", "merchant-buyer-key").send({ cartId: merchantCartId }).expect(201);
    expect(merchantOrder.body.data.pickupCode).toMatch(/^\d{6}$/);

    await request(app.getHttpServer()).get(`/api/v1/orders/${created.body.data.id}`).set("Authorization", `Bearer ${merchantBuyerToken}`).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/orders/${created.body.data.id}/cancel`).set("Authorization", `Bearer ${merchantBuyerToken}`).send({}).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/orders/${created.body.data.id}/pickup-code/regenerate`).set("Authorization", `Bearer ${merchantBuyerToken}`).expect(404);

    const list = await request(app.getHttpServer()).get("/api/v1/orders").set("Authorization", `Bearer ${externalBuyerToken}`).expect(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.nextCursor).toBeNull();
  });

  it("keeps the buyer's deadline when the store changes its policy after checkout", async () => {
    const auth = `Bearer ${externalBuyerToken}`;
    async function checkout(key: string) {
      const cart = await prisma.cart.create({
        data: { userId: externalBuyerId, storeId, items: { create: { offerId, quantity: 1 } } },
      });
      const response = await request(app.getHttpServer()).post("/api/v1/orders")
        .set("Authorization", auth).set("Idempotency-Key", key).send({ cartId: cart.id }).expect(201);
      return response.body.data;
    }
    await prisma.store.update({ where: { id: storeId }, data: { buyerCancellationCutoffMinutes: 0 } });
    const first = await checkout("store-cutoff-first");
    expect(first.buyerCancellationDeadlineAt).toBe(first.pickupWindowStartAt);

    await prisma.store.update({ where: { id: storeId }, data: { buyerCancellationCutoffMinutes: 60 } });
    const second = await checkout("store-cutoff-second");
    expect(Date.parse(second.pickupWindowStartAt) - Date.parse(second.buyerCancellationDeadlineAt)).toBe(60 * 60_000);
    await request(app.getHttpServer()).post(`/api/v1/orders/${second.id}/cancel`).set("Authorization", auth).send({}).expect(403);
    const cancelled = await request(app.getHttpServer()).post(`/api/v1/orders/${first.id}/cancel`).set("Authorization", auth).send({}).expect(201);
    expect(cancelled.body.data).toMatchObject({ status: "CANCELLED", buyerCancellationDeadlineAt: first.buyerCancellationDeadlineAt });
  });
});
