import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("Admin HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let studentToken: string;
  let targetToken: string;
  let adminId: string;
  let targetUserId: string;
  let targetSessionId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const admin = await prisma.user.create({ data: { email: "admin-e2e@campus.edu.vn", displayName: "Admin", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "ADMIN" } } } });
    adminId = admin.id;
    const student = await prisma.user.create({ data: { email: "admin-e2e-student@campus.edu.vn", displayName: "Student", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const target = await prisma.user.create({ data: { email: "admin-e2e-target@campus.edu.vn", displayName: "Target", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    targetUserId = target.id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, role: "ADMIN" | "STUDENT", hash: string) => { const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } }); return { token: await tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] }), sessionId: session.id }; };
    adminToken = (await issue(admin.id, "ADMIN", "admin-e2e-admin")).token;
    studentToken = (await issue(student.id, "STUDENT", "admin-e2e-student")).token;
    const targetSession = await issue(target.id, "STUDENT", "admin-e2e-target");
    targetSessionId = targetSession.sessionId;
    targetToken = targetSession.token;
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("enforces authentication and the Admin role for dashboard and protected resources", async () => {
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").expect(401);
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${studentToken}`).expect(403);
    await request(app.getHttpServer()).get("/api/v1/admin/settings").set("Authorization", `Bearer ${studentToken}`).expect(403);
    await request(app.getHttpServer()).get("/api/v1/admin/audit-logs").expect(401);
    await request(app.getHttpServer()).patch(`/api/v1/admin/users/${targetUserId}/status`)
      .set("Authorization", `Bearer ${studentToken}`).send({ action: "SUSPEND" }).expect(403);

    const dashboard = await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${adminToken}`).expect(200);
    expect(dashboard.body.data.users).toBe(3);
    expect(dashboard.body.meta.requestId).toEqual(expect.any(String));
  });

  it("lists only editable settings, validates per key and audits changes to the effective value", async () => {
    await prisma.systemSetting.create({ data: { key: "internal.other", value: "hidden" } });
    const admin = `Bearer ${adminToken}`;
    const url = "/api/v1/admin/settings";
    const config = await request(app.getHttpServer()).get(url).set("Authorization", admin).expect(200);
    expect(config.body.data.items.map(({ key, value }: { key: string; value: number }) => ({ key, value }))).toEqual([
      { key: "private_file.retention_days", value: 365 },
    ]);
    await request(app.getHttpServer()).put(`${url}/order.cancellation_cutoff_minutes`).set("Authorization", admin).send({ value: 30 }).expect(400);
    await request(app.getHttpServer()).put(`${url}/private_file.retention_days`).set("Authorization", admin).send({ value: "30" }).expect(400);
    await request(app.getHttpServer()).put(`${url}/internal.other`).set("Authorization", admin).send({ value: 20 }).expect(400);
    const saved = await request(app.getHttpServer()).put(`${url}/private_file.retention_days`).set("Authorization", admin).send({ value: 45 }).expect(200);
    expect(saved.body.data).toMatchObject({ key: "private_file.retention_days", value: 45, updatedAt: expect.any(String) });
    const audit = await prisma.auditLog.findFirst({ where: { action: "system.setting.updated" } });
    expect(audit).toMatchObject({ actorUserId: adminId, before: { value: 365 }, after: { value: 45 } });
  });

  it("audits status changes, returns 404 for unknown users and revokes existing sessions permanently", async () => {
    const admin = `Bearer ${adminToken}`;
    const route = `/api/v1/admin/users/${targetUserId}/status`;
    const target = `Bearer ${targetToken}`;
    await request(app.getHttpServer()).patch("/api/v1/admin/users/00000000-0000-4000-8000-000000000000/status")
      .set("Authorization", admin).send({ action: "SUSPEND" }).expect(404);
    await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", target).expect(200);
    const suspended = await request(app.getHttpServer()).patch(route).set("Authorization", admin)
      .send({ action: "SUSPEND", reason: "Policy violation" }).expect(200);
    expect(suspended.body.data).toMatchObject({ id: targetUserId, status: "SUSPENDED" });
    expect(suspended.body.data).not.toHaveProperty("passwordHash");
    const session = await prisma.refreshSession.findUniqueOrThrow({ where: { id: targetSessionId } });
    expect(session.revokedAt).not.toBeNull();
    await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", target).expect(401);
    const restored = await request(app.getHttpServer()).patch(route).set("Authorization", admin)
      .send({ action: "REACTIVATE", reason: "Review complete" }).expect(200);
    expect(restored.body.data.status).toBe("ACTIVE");
    await request(app.getHttpServer()).get("/api/v1/auth/me").set("Authorization", target).expect(401);
    expect(await prisma.auditLog.findMany({ where: { entityId: targetUserId }, orderBy: { id: "asc" } })).toMatchObject([
      { actorUserId: adminId, before: { status: "ACTIVE" }, after: { status: "SUSPENDED", reason: "Policy violation" } },
      { actorUserId: adminId, before: { status: "SUSPENDED" }, after: { status: "ACTIVE", reason: "Review complete" } },
    ]);
  });

  it("paginates users and audit entries, including audit entries with identical timestamps", async () => {
    const admin = `Bearer ${adminToken}`;
    const usersUrl = "/api/v1/admin/users";
    const firstUserPage = await request(app.getHttpServer()).get(`${usersUrl}?limit=1`).set("Authorization", admin).expect(200);
    const secondUserPage = await request(app.getHttpServer())
      .get(`${usersUrl}?limit=1&cursor=${firstUserPage.body.data.nextCursor}`).set("Authorization", admin).expect(200);
    expect(secondUserPage.body.data.items[0].id).not.toBe(firstUserPage.body.data.items[0].id);

    const createdAt = new Date();
    await prisma.auditLog.createMany({ data: Array.from({ length: 21 }, () => ({
      action: "test.event", entityType: "Test", actorUserId: adminId, createdAt, after: { passwordHash: "secret", field: "safe" },
    })) });
    const path = "/api/v1/admin/audit-logs";
    const first = await request(app.getHttpServer()).get(path).set("Authorization", admin).expect(200);
    expect(first.body.data.items).toHaveLength(20);
    expect(first.body.data.items[0]).toMatchObject({ actorUserId: adminId, createdAt: createdAt.toISOString(), after: { field: "safe" } });
    expect(first.body.data.items[0].after).not.toHaveProperty("passwordHash");
    const cursor = first.body.data.nextCursor;
    expect(cursor).toBe(first.body.data.items[19].id);
    const second = await request(app.getHttpServer()).get(`${path}?cursor=${cursor}`).set("Authorization", admin).expect(200);
    expect(second.body.data.items).not.toHaveLength(0);
    expect(second.body.data.items.every(({ id }: { id: string }) => BigInt(id) < BigInt(cursor))).toBe(true);
    expect(second.body.data.nextCursor).toBeNull();
    await request(app.getHttpServer()).get(`${path}?limit=101`).set("Authorization", admin).expect(400);
    await request(app.getHttpServer()).get(`${path}?cursor=9999999999999999999`).set("Authorization", admin).expect(400);
  });

  it("paginates admin reports, hides reported offers from public catalog and blocks duplicate moderation", async () => {
    const admin = `Bearer ${adminToken}`;
    await request(app.getHttpServer()).get("/api/v1/admin/reports").expect(401);
    await request(app.getHttpServer()).get("/api/v1/admin/reports").set("Authorization", `Bearer ${studentToken}`).expect(403);

    const merchant = await prisma.merchant.create({ data: { legalName: "Moderation M", displayName: "Moderation M", contactEmail: "mod-m@example.com" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MOD", name: "Mod Store", slug: "mod-store", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Hidden By Report", originalPriceVnd: 50000, rescuePriceVnd: 20000, initialQuantity: 5, availableQuantity: 5, pickupStartAt: new Date(Date.now() + 60_000), pickupEndAt: new Date(Date.now() + 3_600_000), status: "PUBLISHED", publishAt: new Date() } });
    const r1 = await prisma.report.create({ data: { reporterId: targetUserId, offerId: offer.id, category: "MISLEADING", description: "Offer description mismatch" } });
    await prisma.report.create({ data: { reporterId: targetUserId, storeId: store.id, category: "OTHER", description: "Second report" } });

    const page1 = await request(app.getHttpServer()).get("/api/v1/admin/reports?limit=1").set("Authorization", admin).expect(200);
    expect(page1.body.data.items).toHaveLength(1);
    expect(page1.body.data.nextCursor).toBe(page1.body.data.items[0].id);
    const page2 = await request(app.getHttpServer()).get(`/api/v1/admin/reports?limit=1&cursor=${page1.body.data.nextCursor}`).set("Authorization", admin).expect(200);
    expect(page2.body.data.items).toHaveLength(1);

    await request(app.getHttpServer()).post(`/api/v1/admin/reports/${r1.id}/moderate`).set("Authorization", admin).send({ decision: "RESOLVED", resolutionNote: "   " }).expect(400);
    await request(app.getHttpServer()).post(`/api/v1/admin/reports/${r1.id}/moderate`).set("Authorization", admin).send({ decision: "RESOLVED", resolutionNote: "Removed offer", hideTarget: true }).expect(201);
    await request(app.getHttpServer()).get(`/api/v1/offers/${offer.id}`).expect(200).expect(({ body }) => expect(body.data).toBeNull());
  });

  it("reviews store verifications, lists admin merchants/stores/offers with cursor, and audits status moderation", async () => {
    const admin = `Bearer ${adminToken}`;
    const student = `Bearer ${studentToken}`;
    const merchant = await prisma.merchant.create({
      data: { legalName: "L4 Merchant", displayName: "L4 Merchant", contactEmail: "l4-m@example.com" },
    });
    const store = await prisma.store.create({
      data: {
        merchantId: merchant.id,
        code: "L4-ST",
        name: "L4 Store",
        slug: "l4-store",
        addressLine: "1 Campus Rd",
        city: "HCM",
        status: "PENDING_APPROVAL",
      },
    });
    const verification = await prisma.storeVerification.create({
      data: { storeId: store.id, status: "PENDING" },
    });

    await request(app.getHttpServer()).get("/api/v1/admin/store-verifications").expect(401);
    await request(app.getHttpServer()).get("/api/v1/admin/store-verifications").set("Authorization", student).expect(403);
    await request(app.getHttpServer())
      .post("/api/v1/admin/store-verifications/not-a-uuid/review")
      .set("Authorization", admin)
      .send({ decision: "APPROVED" })
      .expect(404);
    await request(app.getHttpServer())
      .post("/api/v1/admin/store-verifications/00000000-0000-4000-8000-000000000000/review")
      .set("Authorization", admin)
      .send({ decision: "APPROVED" })
      .expect(404);

    const queue = await request(app.getHttpServer()).get("/api/v1/admin/store-verifications").set("Authorization", admin).expect(200);
    expect(queue.body.data.items.some((item: { id: string }) => item.id === verification.id)).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/store-verifications/${verification.id}/review`)
      .set("Authorization", admin)
      .send({ decision: "APPROVED" })
      .expect(201);
    // Reviewing again returns 409
    await request(app.getHttpServer())
      .post(`/api/v1/admin/store-verifications/${verification.id}/review`)
      .set("Authorization", admin)
      .send({ decision: "APPROVED" })
      .expect(409);

    const approvedStore = await prisma.store.findUniqueOrThrow({ where: { id: store.id } });
    expect(approvedStore.status).toBe("ACTIVE");

    const offer1 = await prisma.offer.create({
      data: {
        storeId: store.id,
        title: "L4 Published Offer",
        originalPriceVnd: 50000,
        rescuePriceVnd: 20000,
        initialQuantity: 5,
        availableQuantity: 5,
        pickupStartAt: new Date(Date.now() + 60_000),
        pickupEndAt: new Date(Date.now() + 3_600_000),
        status: "PUBLISHED",
        publishAt: new Date(),
      },
    });
    const offer2 = await prisma.offer.create({
      data: {
        storeId: store.id,
        title: "L4 Draft Offer",
        originalPriceVnd: 40000,
        rescuePriceVnd: 15000,
        initialQuantity: 3,
        availableQuantity: 3,
        pickupStartAt: new Date(Date.now() + 60_000),
        pickupEndAt: new Date(Date.now() + 3_600_000),
        status: "DRAFT",
      },
    });

    await request(app.getHttpServer()).get("/api/v1/admin/merchants").set("Authorization", admin).expect(200);
    await request(app.getHttpServer()).get("/api/v1/admin/stores").set("Authorization", admin).expect(200);

    const page1 = await request(app.getHttpServer())
      .get(`/api/v1/admin/offers?limit=1&storeId=${store.id}`)
      .set("Authorization", admin)
      .expect(200);
    expect(page1.body.data.items).toHaveLength(1);
    expect(page1.body.data.nextCursor).toBeTruthy();

    const page2 = await request(app.getHttpServer())
      .get(`/api/v1/admin/offers?limit=1&storeId=${store.id}&cursor=${page1.body.data.nextCursor}`)
      .set("Authorization", admin)
      .expect(200);
    expect(page2.body.data.items).toHaveLength(1);
    expect(page2.body.data.items[0].id).not.toBe(page1.body.data.items[0].id);

    // Invalid cursor returns empty page instead of 500
    await request(app.getHttpServer())
      .get("/api/v1/admin/offers?cursor=00000000-0000-4000-8000-000000000000")
      .set("Authorization", admin)
      .expect(200)
      .expect(({ body }) => expect(body.data.items).toEqual([]));

    // Suspend offer -> removed from public catalog + audited
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/offers/${offer1.id}/status`)
      .set("Authorization", admin)
      .send({ action: "SUSPEND", reason: "Expired quality" })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/offers/${offer1.id}`)
      .expect(200)
      .expect(({ body }) => expect(body.data).toBeNull());

    const cancelledList = await request(app.getHttpServer())
      .get(`/api/v1/admin/offers?storeId=${store.id}&status=CANCELLED`)
      .set("Authorization", admin)
      .expect(200);
    expect(cancelledList.body.data.items.some((item: { id: string }) => item.id === offer1.id)).toBe(true);
    expect(cancelledList.body.data.items.some((item: { id: string }) => item.id === offer2.id)).toBe(false);

    // Suspend store -> audited
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/stores/${store.id}/status`)
      .set("Authorization", admin)
      .send({ action: "SUSPEND", reason: "Inspection" })
      .expect(200);
    const audits = await prisma.auditLog.findMany({
      where: { entityId: { in: [verification.id, offer1.id, store.id] } },
    });
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining(["store.verification.reviewed", "offer.status.changed", "store.status.changed"]),
    );
  });
});
