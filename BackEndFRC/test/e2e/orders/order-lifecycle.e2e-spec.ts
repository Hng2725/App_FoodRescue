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
  let buyerToken: string;
  let merchantToken: string;
  let otherBranchStaffToken: string;
  let storeId: string;
  let secondStoreId: string;
  let orderId: string;
  let cancellableOrderId: string;
  let pastCutoffOrderId: string;
  let cancellableOfferId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const buyer = await prisma.user.create({ data: { email: "lifecycle-e2e-buyer@example.com", displayName: "Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    const owner = await prisma.user.create({ data: { email: "lifecycle-e2e-owner@campus.edu.vn", displayName: "Owner", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } } });
    const branchStaff = await prisma.user.create({ data: { email: "lifecycle-e2e-staff@campus.edu.vn", displayName: "Staff", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } } });
    const merchant = await prisma.merchant.create({
      data: {
        legalName: "Lifecycle E2E",
        displayName: "Lifecycle E2E",
        contactEmail: "lifecycle-e2e@campus.edu.vn",
        memberships: { create: [{ userId: owner.id, role: "OWNER" }, { userId: branchStaff.id, role: "STAFF" }] },
      },
      include: { memberships: true },
    });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Main", slug: "lifecycle-e2e-main", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const secondStore = await prisma.store.create({ data: { merchantId: merchant.id, code: "B2", name: "Branch 2", slug: "lifecycle-e2e-b2", addressLine: "Campus 2", city: "HCM", status: "ACTIVE" } });
    storeId = store.id;
    secondStoreId = secondStore.id;
    const staffMembership = merchant.memberships.find((m) => m.userId === branchStaff.id)!;
    await prisma.membershipStore.create({ data: { membershipId: staffMembership.id, storeId: secondStoreId } });

    const offer = await prisma.offer.create({ data: { storeId, title: "Pickup meal", originalPriceVnd: 20000, rescuePriceVnd: 10000, initialQuantity: 3, availableQuantity: 0, reservedQuantity: 3, pickupStartAt: new Date(Date.now() + 3600000), pickupEndAt: new Date(Date.now() + 7200000), status: "PUBLISHED", publishAt: new Date() } });
    cancellableOfferId = offer.id;
    const passwords = new PasswordService();
    orderId = (await prisma.order.create({ data: { orderNumber: "FRC-LIFECYCLE-E2E", buyerId: buyer.id, storeId, idempotencyKey: "lifecycle-e2e", requestFingerprint: "e".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, pickupCodeHash: await passwords.hash("654321"), pickupCodeLast4: "4321", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } }, statusHistory: { create: { toStatus: "PENDING", changedByUserId: buyer.id } } } })).id;
    cancellableOrderId = (await prisma.order.create({ data: { orderNumber: "FRC-CANCEL-E2E", buyerId: buyer.id, storeId, idempotencyKey: "cancel-e2e", requestFingerprint: "f".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, pickupCodeHash: await passwords.hash("111111"), pickupCodeLast4: "1111", pickupWindowStartAt: new Date(Date.now() + 3_600_000), pickupWindowEndAt: new Date(Date.now() + 7_200_000), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;
    pastCutoffOrderId = (await prisma.order.create({ data: { orderNumber: "FRC-CUTOFF-E2E", buyerId: buyer.id, storeId, idempotencyKey: "cutoff-e2e", requestFingerprint: "g".repeat(64), subtotalVnd: 20000, discountVnd: 10000, totalVnd: 10000, pickupCodeHash: await passwords.hash("222222"), pickupCodeLast4: "2222", pickupWindowStartAt: new Date(Date.now() + 5 * 60_000), pickupWindowEndAt: new Date(Date.now() + 3_600_000), items: { create: { offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: 10000, originalPriceVnd: 20000, quantity: 1, lineTotalVnd: 10000 } } } })).id;

    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, role: "BUYER" | "MERCHANT", hash: string) => {
      const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } });
      return tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] });
    };
    buyerToken = await issue(buyer.id, "BUYER", "lifecycle-buyer");
    merchantToken = await issue(owner.id, "MERCHANT", "lifecycle-owner");
    otherBranchStaffToken = await issue(branchStaff.id, "MERCHANT", "lifecycle-staff");
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("enforces store scope, pickup code regeneration, cutoff cancellation and cursor pagination", async () => {
    const auth = { Authorization: `Bearer ${merchantToken}` };
    const buyerAuth = { Authorization: `Bearer ${buyerToken}` };

    await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/orders`).set("Authorization", `Bearer ${otherBranchStaffToken}`).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set("Authorization", `Bearer ${otherBranchStaffToken}`).send({ action: "CONFIRM" }).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/stores/${secondStoreId}/orders/${orderId}/status`).set(auth).send({ action: "CONFIRM" }).expect(404);

    await request(app.getHttpServer()).post(`/api/v1/orders/${pastCutoffOrderId}/cancel`).set(buyerAuth).send({}).expect(403);
    await request(app.getHttpServer()).post(`/api/v1/orders/${cancellableOrderId}/cancel`).set(buyerAuth).send({ reason: "Change of plans" }).expect(201);
    const stockAfterCancel = await prisma.offer.findUniqueOrThrow({ where: { id: cancellableOfferId } });
    expect(stockAfterCancel.availableQuantity).toBe(1);
    await request(app.getHttpServer()).post(`/api/v1/orders/${cancellableOrderId}/cancel`).set(buyerAuth).send({}).expect(409);

    const regen = await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/pickup-code/regenerate`).set(buyerAuth).expect(201);
    const newCode = regen.body.data.pickupCode as string;
    expect(newCode).toMatch(/^\d{6}$/);
    expect(regen.body.data.pickupCodeLast4).toBe(newCode.slice(-4));

    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "READY" }).expect(409);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "CANCEL" }).expect(400);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "CONFIRM" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "READY" }).expect(201);
    await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "COMPLETE", pickupCode: "654321" }).expect(403);
    const completed = await request(app.getHttpServer()).post(`/api/v1/stores/${storeId}/orders/${orderId}/status`).set(auth).send({ action: "COMPLETE", pickupCode: newCode }).expect(201);
    expect(completed.body.data.status).toBe("COMPLETED");
    await request(app.getHttpServer()).post(`/api/v1/orders/${orderId}/cancel`).set(buyerAuth).send({}).expect(409);

    const boardPage1 = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/orders?limit=2`).set(auth).expect(200);
    expect(boardPage1.body.data.items).toHaveLength(2);
    expect(boardPage1.body.data.nextCursor).toEqual(expect.any(String));
    expect(boardPage1.body.data.items[0].pickupCodeHash).toBeUndefined();
    const boardPage2 = await request(app.getHttpServer()).get(`/api/v1/stores/${storeId}/orders?limit=2&cursor=${boardPage1.body.data.nextCursor}`).set(auth).expect(200);
    expect(boardPage2.body.data.items).toHaveLength(1);
    expect(boardPage2.body.data.nextCursor).toBeNull();
  });
});
