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

class StaffEmailCapture {
  invitations: Array<{ email: string; token: string }> = [];
  async sendVerification(): Promise<void> {}
  async sendPasswordReset(): Promise<void> {}
  async sendStaffInvitation(command: { email: string; token: string }) {
    this.invitations.push(command);
  }
}

describe("merchant and staff HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let ownerToken: string;
  let staffToken: string;
  let outsiderToken: string;
  let ownerUserId: string;
  let merchantId: string;
  const email = new StaffEmailCapture();

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const makeUser = (address: string) =>
      prisma.user.create({
        data: {
          email: address,
          displayName: address,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          roles: { create: [{ role: "BUYER" }, { role: "STUDENT" }] },
        },
      });
    const [owner, staff, outsider] = await Promise.all([
      makeUser("merchant-owner@campus.edu.vn"),
      makeUser("merchant-staff@campus.edu.vn"),
      makeUser("merchant-outsider@campus.edu.vn"),
    ]);
    ownerUserId = owner.id;
    app = await createTestApp({
      providerOverrides: [
        { token: "TRANSACTIONAL_EMAIL_PORT", value: email },
      ],
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
    const tokenService = app.get(TokenService);
    const issue = async (userId: string, hash: string) => {
      const session = await prisma.refreshSession.create({
        data: {
          userId,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      return tokenService.issueAccessToken({
        sub: userId,
        sid: session.id,
        roles: ["BUYER", "STUDENT"],
      });
    };
    ownerToken = await issue(owner.id, "merchant-owner-session");
    staffToken = await issue(staff.id, "merchant-staff-session");
    outsiderToken = await issue(outsider.id, "merchant-outsider-session");
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("creates a merchant with owner access and multiple branches", async () => {
    const merchant = await request(app.getHttpServer())
      .post("/api/v1/merchants")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        legalName: "Campus Canteen Company",
        displayName: "Campus Canteen",
        contactEmail: "canteen@campus.edu.vn",
      })
      .expect(201);
    merchantId = merchant.body.data.id as string;

    const plan = await prisma.subscriptionPlan.create({
      data: {
        code: "MERCHANT-E2E",
        name: "Merchant E2E",
        priceVnd: 0,
        durationDays: 30,
        branchLimit: 5,
        staffLimit: 5,
        offerLimitPerDay: 20,
      },
    });
    await prisma.merchantSubscription.create({
      data: {
        merchantId,
        planId: plan.id,
        status: "ACTIVE",
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    for (const [code, slug] of [
      ["MAIN", "campus-canteen-main"],
      ["DORM", "campus-canteen-dorm"],
    ]) {
      await request(app.getHttpServer())
        .post(`/api/v1/merchants/${merchantId}/stores`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          code,
          name: `${code} Branch`,
          slug,
          addressLine: "1 Campus Road",
          city: "Ho Chi Minh City",
          businessHours: [
            { dayOfWeek: 1, opensAt: "08:00", closesAt: "18:00", isClosed: false },
          ],
        })
        .expect(201);
    }
    const stores = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(stores.body.data.items).toHaveLength(2);
  });

  it("invites an existing user who accepts into the merchant", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/staff/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "MERCHANT-STAFF@campus.edu.vn", role: "STAFF" })
      .expect(201);
    expect(email.invitations).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/api/v1/staff-invitations/${email.invitations[0]!.token}/accept`)
      .set("Authorization", `Bearer ${staffToken}`)
      .expect(201);

    const staff = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/staff`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(staff.body.data.items).toHaveLength(2);

    // Owner keeps BUYER role after creating merchant
    const ownerRoles = await prisma.userRole.findMany({ where: { userId: ownerUserId } });
    expect(ownerRoles.map((r) => r.role)).toEqual(
      expect.arrayContaining(["BUYER", "MERCHANT"]),
    );

    // GET /merchants returns active membership for owner & staff, empty for outsider, 401 for unauth
    await request(app.getHttpServer()).get("/api/v1/merchants").expect(401);
    const ownerMerchants = await request(app.getHttpServer())
      .get("/api/v1/merchants")
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerMerchants.body.data.items).toHaveLength(1);
    expect(ownerMerchants.body.data.items[0].membership.role).toBe("OWNER");

    const staffMerchants = await request(app.getHttpServer())
      .get("/api/v1/merchants")
      .set("Authorization", `Bearer ${staffToken}`)
      .expect(200);
    expect(staffMerchants.body.data.items).toHaveLength(1);
    expect(staffMerchants.body.data.items[0].membership.role).toBe("STAFF");

    const outsiderMerchants = await request(app.getHttpServer())
      .get("/api/v1/merchants")
      .set("Authorization", `Bearer ${outsiderToken}`)
      .expect(200);
    expect(outsiderMerchants.body.data.items).toHaveLength(0);

    // Outsider receives 403 on merchant stores; staff only sees assigned stores
    await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/stores`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .expect(403);

    const staffMembership = staff.body.data.items.find(
      (item: { role: string }) => item.role === "STAFF",
    );
    const ownerMembership = staff.body.data.items.find(
      (item: { role: string }) => item.role === "OWNER",
    );
    const allStores = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    const firstStoreId = allStores.body.data.items[0].id as string;

    await request(app.getHttpServer())
      .put(`/api/v1/merchants/${merchantId}/staff/${staffMembership.id}/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ storeIds: [firstStoreId] })
      .expect(200);

    const staffStores = await request(app.getHttpServer())
      .get(`/api/v1/merchants/${merchantId}/stores`)
      .set("Authorization", `Bearer ${staffToken}`)
      .expect(200);
    expect(staffStores.body.data.items).toHaveLength(1);
    expect(staffStores.body.data.items[0].id).toBe(firstStoreId);

    // Last owner cannot be removed (409) or demoted (409) or self-transferred (400)
    await request(app.getHttpServer())
      .delete(`/api/v1/merchants/${merchantId}/staff/${ownerMembership.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(409);

    await request(app.getHttpServer())
      .patch(`/api/v1/merchants/${merchantId}/staff/${ownerMembership.id}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "MANAGER" })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/merchants/${merchantId}/staff/transfer-ownership`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ targetMembershipId: ownerMembership.id })
      .expect(400);

    // Assigning stores to an unknown/foreign membership returns 404
    await request(app.getHttpServer())
      .put(`/api/v1/merchants/${merchantId}/staff/00000000-0000-4000-8000-000000000000/stores`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ storeIds: [firstStoreId] })
      .expect(404);
  });
});
