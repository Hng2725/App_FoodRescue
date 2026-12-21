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
  let buyerToken: string;
  let otherBuyerToken: string;
  let nonBuyerToken: string;
  let adminToken: string;
  let orderId: string;
  let pendingOrderId: string;
  let storeId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({ data: { email: "engagement-e2e@example.com", displayName: "Reviewer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    const otherBuyer = await prisma.user.create({ data: { email: "engagement-other@example.com", displayName: "Other", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    const merchantOnly = await prisma.user.create({ data: { email: "engagement-merchant@example.com", displayName: "Merchant Only", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } } });
    const admin = await prisma.user.create({ data: { email: "engagement-admin@example.com", displayName: "Admin", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "ADMIN" } } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Engagement E2E", displayName: "Engagement E2E", contactEmail: "engagement-e2e-merchant@campus.edu.vn" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "engagement-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 2, availableQuantity: 0, pickupStartAt: new Date(Date.now() - 7200000), pickupEndAt: new Date(Date.now() - 3600000), status: "ENDED" } });
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-ENGAGEMENT-E2E", buyerId: buyer.id, storeId, idempotencyKey: "engagement-e2e", requestFingerprint: "h".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, status: "COMPLETED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, completedAt: new Date(), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;
    pendingOrderId = (await prisma.order.create({ data: { orderNumber: "FRC-ENGAGEMENT-PEND", buyerId: buyer.id, storeId, idempotencyKey: "engagement-pend", requestFingerprint: "i".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, status: "READY_FOR_PICKUP", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt } })).id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, hash: string, role: "BUYER" | "MERCHANT" | "ADMIN") => {
      const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } });
      return tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] });
    };
    buyerToken = await issue(buyer.id, "engagement-buyer", "BUYER");
    otherBuyerToken = await issue(otherBuyer.id, "engagement-other", "BUYER");
    nonBuyerToken = await issue(merchantOnly.id, "engagement-merchant", "MERCHANT");
    adminToken = await issue(admin.id, "engagement-admin", "ADMIN");
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("enforces review ownership, BUYER role, updates, reports validation and moderation effects", async () => {
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).send({ rating: 5 }).expect(401);
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${nonBuyerToken}`).send({ rating: 5 }).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${otherBuyerToken}`).send({ rating: 5 }).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/orders/${pendingOrderId}/review`).set("Authorization", `Bearer ${buyerToken}`).send({ rating: 5 }).expect(409);

    const review = await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${buyerToken}`).send({ rating: 5, comment: "Good rescue meal" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/review`).set("Authorization", `Bearer ${buyerToken}`).send({ rating: 4 }).expect(409).expect(({ body }) => expect(body.error.code).toBe("REVIEW_ALREADY_EXISTS"));

    await request(app.getHttpServer()).patch(`/api/v1/reviews/${review.body.data.id}`).set("Authorization", `Bearer ${otherBuyerToken}`).send({ rating: 2 }).expect(404);
    const updated = await request(app.getHttpServer()).patch(`/api/v1/reviews/${review.body.data.id}`).set("Authorization", `Bearer ${buyerToken}`).send({ rating: 4, comment: "Updated comment" }).expect(200);
    expect(updated.body.data).toMatchObject({ rating: 4, comment: "Updated comment" });

    const reviews = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/reviews`).expect(200);
    expect(reviews.body.data.items).toHaveLength(1);
    expect(reviews.body.data.nextCursor).toBeNull();

    await request(app.getHttpServer()).post("/api/v1/reports").send({ storeId, category: "OTHER", description: "Guest" }).expect(401);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${buyerToken}`).send({ reviewId: review.body.data.id, storeId, category: "OTHER", description: "Two targets" }).expect(400);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${buyerToken}`).send({ storeId, category: "   ", description: "Blank category" }).expect(400);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${otherBuyerToken}`).send({ orderId, category: "ORDER", description: "Someone else order" }).expect(404);
    await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${buyerToken}`).send({ storeId: "00000000-0000-4000-8000-000000000099", category: "STORE", description: "Missing store" }).expect(404);

    const createdReport = await request(app.getHttpServer()).post("/api/v1/reports").set("Authorization", `Bearer ${buyerToken}`).send({ reviewId: review.body.data.id, category: "CONTENT", description: "Please review this content" }).expect(201);
    const reports = await request(app.getHttpServer()).get("/api/v1/me/reports").set("Authorization", `Bearer ${buyerToken}`).expect(200);
    expect(reports.body.data.items).toHaveLength(1);
    expect(reports.body.data.nextCursor).toBeNull();

    await request(app.getHttpServer()).post(`/api/v1/admin/reports/${createdReport.body.data.id}/moderate`).set("Authorization", `Bearer ${buyerToken}`).send({ decision: "RESOLVED", resolutionNote: "Not admin" }).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/admin/reports/${createdReport.body.data.id}/moderate`).set("Authorization", `Bearer ${adminToken}`).send({ decision: "RESOLVED", resolutionNote: "Hidden review", hideTarget: true }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/admin/reports/${createdReport.body.data.id}/moderate`).set("Authorization", `Bearer ${adminToken}`).send({ decision: "DISMISSED", resolutionNote: "Second time" }).expect(409);

    const afterHideReviews = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/reviews`).expect(200);
    expect(afterHideReviews.body.data.items).toHaveLength(0);
    const afterReports = await request(app.getHttpServer()).get("/api/v1/me/reports").set("Authorization", `Bearer ${buyerToken}`).expect(200);
    expect(afterReports.body.data.items[0]).toMatchObject({ status: "RESOLVED", resolutionNote: "Hidden review" });
  });
});
