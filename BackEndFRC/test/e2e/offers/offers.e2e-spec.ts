import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("offer HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerToken: string;
  let studentToken: string;
  let merchantId: string;
  let storeId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const owner = await prisma.user.create({ data: { email: "offers-owner@campus.edu.vn", displayName: "Owner", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "MERCHANT" } } } });
    const student = await prisma.user.create({ data: { email: "offers-student@campus.edu.vn", displayName: "Student", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Offer Merchant", displayName: "Offer Merchant", contactEmail: "offers@campus.edu.vn", memberships: { create: { userId: owner.id, role: "OWNER" } } } });
    merchantId = merchant.id;
    const store = await prisma.store.create({ data: { merchantId, code: "MAIN", name: "Main", slug: "offer-main", addressLine: "Campus", city: "Ho Chi Minh City", latitude: "10.762622", longitude: "106.660172", status: "ACTIVE" } });
    storeId = store.id;
    const plan = await prisma.subscriptionPlan.create({ data: { code: "OFFER-E2E", name: "Offer E2E", priceVnd: 0, durationDays: 30, branchLimit: 2, staffLimit: 2, offerLimitPerDay: 5 } });
    await prisma.merchantSubscription.create({ data: { merchantId, planId: plan.id, status: "ACTIVE", startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 86400000) } });
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokenService = app.get(TokenService);
    const issue = async (userId: string, role: "MERCHANT" | "STUDENT") => {
      const session = await prisma.refreshSession.create({ data: { userId, tokenHash: `offer-${role}`, expiresAt: new Date(Date.now() + 3600000) } });
      return tokenService.issueAccessToken({ sub: userId, sid: session.id, roles: [role] });
    };
    ownerToken = await issue(owner.id, "MERCHANT");
    studentToken = await issue(student.id, "STUDENT");
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("creates, publishes, discovers and favorites an offer", async () => {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/stores/${storeId}/offers`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Rescue lunch", originalPriceVnd: 50000, rescuePriceVnd: 25000, initialQuantity: 4, pickupStartAt: new Date(Date.now() + 3600000).toISOString(), pickupEndAt: new Date(Date.now() + 7200000).toISOString(), imageFileIds: [], allergenIds: [] })
      .expect(201);
    expect(created.body.data.status).toBe("DRAFT");
    await request(app.getHttpServer()).get(`/api/v1/offers/${created.body.data.id}`).expect(200).expect(({ body }) => expect(body.data).toBeNull());
    await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/stores/${storeId}/offers/${created.body.data.id}/publish`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(201);
    const publicList = await request(app.getHttpServer()).get("/api/v1/offers?limit=10").expect(200);
    expect(publicList.body.data.items).toHaveLength(1);
    const favorite = await request(app.getHttpServer()).post("/api/v1/me/favorites").set("Authorization", `Bearer ${studentToken}`).send({ offerId: created.body.data.id }).expect(201);
    const favorites = await request(app.getHttpServer()).get("/api/v1/me/favorites").set("Authorization", `Bearer ${studentToken}`).expect(200);
    expect(favorites.body.data.items).toHaveLength(1);
    await request(app.getHttpServer()).delete(`/api/v1/me/favorites/${favorite.body.data.id}`).set("Authorization", `Bearer ${studentToken}`).expect(200);
  });
});
