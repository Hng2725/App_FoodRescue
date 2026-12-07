import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PasswordService } from "../../../src/auth/password.service";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("order lifecycle HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let studentToken: string;
  let merchantToken: string;
  let storeId: string;
  let orderId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({ data: { email: "lifecycle-e2e-student@campus.edu.vn", displayName: "Student", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const owner = await prisma.user.create({ data: { email: "lifecycle-e2e-owner@campus.edu.vn", displayName: "Owner", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Lifecycle E2E", displayName: "Lifecycle E2E", contactEmail: "lifecycle-e2e@campus.edu.vn", memberships: { create: { userId: owner.id, role: "OWNER" } } } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "lifecycle-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    const offer = await prisma.offer.create({ data: { storeId, title: "Pickup meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 1, availableQuantity: 0, reservedQuantity: 1, pickupStartAt: new Date(Date.now() + 3600000), pickupEndAt: new Date(Date.now() + 7200000), status: "PUBLISHED", publishAt: new Date() } });
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-LIFECYCLE-E2E", studentId: student.id, storeId, idempotencyKey: "lifecycle-e2e", requestFingerprint: "e".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, pickupCodeHash: await new PasswordService().hash("654321"), pickupCodeLast4: "4321", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } }, statusHistory: { create: { toStatus: "PENDING", changedByUserId: student.id } } } })).id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, role: "STUDENT" | "MERCHANT") => { const session = await prisma.refreshSession.create({ data: { userId, tokenHash: `lifecycle-${role}`, expiresAt: new Date(Date.now() + 3600000) } }); return tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] }); };
    studentToken = await issue(student.id, "STUDENT");
    merchantToken = await issue(owner.id, "MERCHANT");
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("moves through fulfillment and verifies the pickup code", async () => {
    const auth = { Authorization: `Bearer ${merchantToken}` };
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "CONFIRM" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "READY" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "COMPLETE", pickupCode: "000000" }).expect(403);
    const completed = await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "COMPLETE", pickupCode: "654321" }).expect(201);
    expect(completed.body.data.status).toBe("COMPLETED");
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/cancel`).set("Authorization", `Bearer ${studentToken}`).send({}).expect(409);
    const board = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/orders`).set(auth).expect(200);
    expect(board.body.data.items[0].pickupCodeHash).toBeUndefined();
  });
});
