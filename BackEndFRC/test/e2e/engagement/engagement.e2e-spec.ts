import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("engagement HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let orderId: string;
  let storeId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "engagement-e2e@campus.edu.vn", displayName: "Reviewer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Engagement E2E", displayName: "Engagement E2E", contactEmail: "engagement-e2e-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "engagement-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 1, availableQuantity: 0, pickupStartAt: new Date(Date.now() - 7200000), pickupEndAt: new Date(Date.now() - 3600000), status: "ENDED" } });
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-ENGAGEMENT-E2E", studentId: student.id, storeId, idempotencyKey: "engagement-e2e", requestFingerprint: "h".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, status: "COMPLETED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, completedAt: new Date(), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const session = await prisma.refreshSession.create({ data: { userId: student.id, tokenHash: "engagement-e2e", expiresAt: new Date(Date.now() + 3600000) } });
    token = await app.get(TokenService).issueAccessToken({ sub: student.id, sid: session.id, roles: ["STUDENT"] });
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("creates one review and a single-target report", async () => {
    const review = await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${token}`).send({ rating: 5, comment: "Good rescue meal" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${token}`).send({ rating: 4 }).expect(409).expect(({ body }) => expect(body.error.code).toBe("REVIEW_ALREADY_EXISTS"));
    const reviews = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/reviews`).expect(200);
    expect(reviews.body.data.items).toHaveLength(1);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${token}`).send({ reviewId: review.body.data.id, storeId, category: "OTHER", description: "Two targets" }).expect(400);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${token}`).send({ reviewId: review.body.data.id, category: "CONTENT", description: "Please review this content" }).expect(201);
    const reports = await request(app.getHttpServer()).get("/api/v1/me/reports").set("Authorization", `Bearer ${token}`).expect(200);
    expect(reports.body.data.items).toHaveLength(1);
  });
});
