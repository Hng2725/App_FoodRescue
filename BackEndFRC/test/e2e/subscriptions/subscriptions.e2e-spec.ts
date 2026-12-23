import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("subscription HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerToken: string;
  let adminToken: string;
  let merchantId: string;
  let planId: string;
  let proofFileId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const owner = await prisma.user.create({
      data: {
        email: "subscription-owner@campus.edu.vn",
        displayName: "Owner",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "MERCHANT" } },
      },
    });
    const admin = await prisma.user.create({
      data: {
        email: "subscription-admin@campus.edu.vn",
        displayName: "Admin",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "ADMIN" } },
      },
    });
    const merchant = await prisma.merchant.create({
      data: {
        legalName: "Subscription Merchant",
        displayName: "Subscription Merchant",
        contactEmail: "subscriptions@campus.edu.vn",
        memberships: {
          create: { userId: owner.id, role: "OWNER", status: "ACTIVE" },
        },
      },
    });
    merchantId = merchant.id;
    const plan = await prisma.subscriptionPlan.create({
      data: {
        code: "DEMO",
        name: "Demo",
        priceVnd: 99000,
        durationDays: 30,
        branchLimit: 2,
        staffLimit: 3,
        offerLimitPerDay: 10,
      },
    });
    planId = plan.id;
    const proof = await prisma.storedFile.create({
      data: {
        storageProvider: "fake",
        bucket: "private",
        objectKey: `users/${owner.id}/payment-proof/proof.pdf`,
        originalName: "proof.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1000,
        visibility: "PRIVATE",
        category: "PAYMENT_PROOF",
      },
    });
    proofFileId = proof.id;
    app = await createTestApp({
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
    const tokenService = app.get(TokenService);
    const issue = async (userId: string, roles: Array<"ADMIN" | "MERCHANT">) => {
      const session = await prisma.refreshSession.create({
        data: {
          userId,
          tokenHash: `session-${userId}`,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      return tokenService.issueAccessToken({ sub: userId, sid: session.id, roles });
    };
    ownerToken = await issue(owner.id, ["MERCHANT"]);
    adminToken = await issue(admin.id, ["ADMIN"]);
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("submits and approves a manual payment into an active subscription", async () => {
    const payment = await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/subscription-payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        planId,
        amountVnd: 99000,
        provider: "bank-transfer",
        transactionRef: "TX-DEMO-001",
        proofFileId,
      })
      .expect(201);

    const queue = await request(app.getHttpServer())
      .get("/api/v1/admin/subscription-payments")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.data.items).toHaveLength(1);

    const approved = await request(app.getHttpServer())
      .post(`/api/v1/admin/subscription-payments/${payment.body.data.id}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "APPROVED" })
      .expect(201);
    expect(approved.body.data.status).toBe("ACTIVE");

    const current = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/subscription`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(current.body.data.planCode).toBe("DEMO");
    expect(current.body.data.limits.branches).toBe(2);
  });

  it("rejects a duplicate transaction reference and a rejection without reason", async () => {
    const duplicate = await prisma.storedFile.create({
      data: {
        storageProvider: "fake",
        bucket: "private",
        objectKey: `users/${(await prisma.merchantMembership.findFirstOrThrow({ where: { merchantId } })).userId}/payment-proof/proof-2.pdf`,
        originalName: "proof-2.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1000,
        visibility: "PRIVATE",
        category: "PAYMENT_PROOF",
      },
    });
    const first = await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/subscription-payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ planId, amountVnd: 99000, provider: "bank", transactionRef: "TX-DUP", proofFileId: duplicate.id })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/subscription-payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ planId, amountVnd: 99000, provider: "bank", transactionRef: "TX-DUP", proofFileId: duplicate.id })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe("PAYMENT_TRANSACTION_DUPLICATE"));
    await request(app.getHttpServer())
      .post(`/api/v1/admin/subscription-payments/${first.body.data.id}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "REJECTED" })
      .expect(400);

    // Reject with reason -> audited, visible in merchant payment list, and re-review returns 409
    await request(app.getHttpServer())
      .post(`/api/v1/admin/subscription-payments/${first.body.data.id}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "REJECTED", rejectionReason: "Blurry receipt" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/subscription-payments/${first.body.data.id}/review`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ decision: "APPROVED" })
      .expect(409);

    const rejectionAudit = await prisma.auditLog.findFirst({
      where: { action: "subscription.payment.rejected", entityId: first.body.data.id },
    });
    expect(rejectionAudit).not.toBeNull();

    const merchantPayments = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/subscription-payments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(merchantPayments.body.data.items[0]).toMatchObject({
      id: first.body.data.id,
      status: "REJECTED",
      rejectionReason: "Blurry receipt",
    });

    // Admin plan creation & non-admin 403 check
    await request(app.getHttpServer())
      .post("/api/v1/admin/subscription-plans")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        code: "PRO-FORBIDDEN",
        name: "Forbidden",
        priceVnd: 199000,
        durationDays: 30,
        branchLimit: 5,
        staffLimit: 10,
        offerLimitPerDay: 30,
      })
      .expect(403);

    const createdPlan = await request(app.getHttpServer())
      .post("/api/v1/admin/subscription-plans")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "PRO-E2E",
        name: "Pro Plan",
        priceVnd: 199000,
        durationDays: 30,
        branchLimit: 5,
        staffLimit: 10,
        offerLimitPerDay: 30,
      })
      .expect(201);
    expect(createdPlan.body.data.code).toBe("PRO-E2E");
  });
});
