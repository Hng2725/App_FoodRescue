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
      { key: "order.cancellation_cutoff_minutes", value: 30 },
      { key: "private_file.retention_days", value: 365 },
    ]);
    await request(app.getHttpServer()).put(`${url}/order.cancellation_cutoff_minutes`).set("Authorization", admin).send({ value: -1 }).expect(400);
    await request(app.getHttpServer()).put(`${url}/private_file.retention_days`).set("Authorization", admin).send({ value: "30" }).expect(400);
    await request(app.getHttpServer()).put(`${url}/internal.other`).set("Authorization", admin).send({ value: 20 }).expect(400);
    const saved = await request(app.getHttpServer()).put(`${url}/order.cancellation_cutoff_minutes`).set("Authorization", admin).send({ value: 45 }).expect(200);
    expect(saved.body.data).toMatchObject({ key: "order.cancellation_cutoff_minutes", value: 45, updatedAt: expect.any(String) });
    const audit = await prisma.auditLog.findFirst({ where: { action: "system.setting.updated" } });
    expect(audit).toMatchObject({ actorUserId: adminId, before: { value: 30 }, after: { value: 45 } });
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
});
