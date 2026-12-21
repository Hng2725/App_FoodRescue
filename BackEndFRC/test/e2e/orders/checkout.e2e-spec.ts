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
  let token: string;
  let cartId: string;
  let studentId: string;
  let storeId: string;
  let offerId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "checkout-e2e@campus.edu.vn", displayName: "Checkout", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Checkout E2E", displayName: "Checkout E2E", contactEmail: "checkout-e2e-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "checkout-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Checkout meal", originalPriceVnd: 40000, rescuePriceVnd: 15000, initialQuantity: 3, availableQuantity: 3, pickupStartAt: new Date(Date.now() + 20 * 60000), pickupEndAt: new Date(Date.now() + 3600000), status: "PUBLISHED", publishAt: new Date() } });
    studentId = student.id;
    storeId = store.id;
    offerId = offer.id;
    cartId = (await prisma.cart.create({ data: { userId: student.id, storeId: store.id, items: { create: { offerId: offer.id, quantity: 1 } } } })).id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const session = await prisma.refreshSession.create({ data: { userId: student.id, tokenHash: "checkout-e2e", expiresAt: new Date(Date.now() + 3600000) } });
    token = await app.get(TokenService).issueAccessToken({ sub: student.id, sid: session.id, roles: ["STUDENT"] });
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("requires an idempotency key and returns the pickup code only on creation", async () => {
    await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${token}`).send({ cartId }).expect(400);
    const created = await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", "checkout-e2e-key").send({ cartId }).expect(201);
    expect(created.body.data.pickupCode).toMatch(/^\d{6}$/);
    expect(created.body.data.pickupCodeHash).toBeUndefined();
    const replay = await request(app.getHttpServer()).post("/api/v1/orders").set("Authorization", `Bearer ${token}`).set("Idempotency-Key", "checkout-e2e-key").send({ cartId }).expect(201);
    expect(replay.body.data.id).toBe(created.body.data.id);
    expect(replay.body.data.pickupCode).toBeUndefined();
    const list = await request(app.getHttpServer()).get("/api/v1/orders").set("Authorization", `Bearer ${token}`).expect(200);
    expect(list.body.data.items).toHaveLength(1);
  });

  it("keeps the buyer's deadline when the store changes its policy after checkout", async () => {
    const auth = `Bearer ${token}`;
    async function checkout(key: string) {
      const cart = await prisma.cart.create({
        data: { userId: studentId, storeId, items: { create: { offerId, quantity: 1 } } },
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
