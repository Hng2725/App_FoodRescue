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
  let targetUserId: string;
  let targetSessionId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const admin = await prisma.user.create({ data: { email: "admin-e2e@campus.edu.vn", displayName: "Admin", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "ADMIN" } } } });
    const student = await prisma.user.create({ data: { email: "admin-e2e-student@campus.edu.vn", displayName: "Student", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const target = await prisma.user.create({ data: { email: "admin-e2e-target@campus.edu.vn", displayName: "Target", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    targetUserId = target.id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const tokens = app.get(TokenService);
    const issue = async (userId: string, role: "ADMIN" | "STUDENT", hash: string) => { const session = await prisma.refreshSession.create({ data: { userId, tokenHash: hash, expiresAt: new Date(Date.now() + 3600000) } }); return { token: await tokens.issueAccessToken({ sub: userId, sid: session.id, roles: [role] }), sessionId: session.id }; };
    adminToken = (await issue(admin.id, "ADMIN", "admin-e2e-admin")).token;
    studentToken = (await issue(student.id, "STUDENT", "admin-e2e-student")).token;
    targetSessionId = (await issue(target.id, "STUDENT", "admin-e2e-target")).sessionId;
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("enforces the Admin role, validates settings and audits suspension", async () => {
    await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${studentToken}`).expect(403);
    const dashboard = await request(app.getHttpServer()).get("/api/v1/admin/dashboard").set("Authorization", `Bearer ${adminToken}`).expect(200);
    expect(dashboard.body.data.users).toBe(3);
    await request(app.getHttpServer()).put("/api/v1/admin/settings/order.cancellation_cutoff_minutes").set("Authorization", `Bearer ${adminToken}`).send({ value: -1 }).expect(400);
    await request(app.getHttpServer()).put("/api/v1/admin/settings/order.cancellation_cutoff_minutes").set("Authorization", `Bearer ${adminToken}`).send({ value: 45 }).expect(200);
    await request(app.getHttpServer()).patch(`/api/v1/admin/users/${targetUserId}/status`).set("Authorization", `Bearer ${adminToken}`).send({ action: "SUSPEND", reason: "Policy violation" }).expect(200);
    const session = await prisma.refreshSession.findUniqueOrThrow({ where: { id: targetSessionId } });
    expect(session.revokedAt).not.toBeNull();
    const audits = await request(app.getHttpServer()).get("/api/v1/admin/audit-logs").set("Authorization", `Bearer ${adminToken}`).expect(200);
    expect(audits.body.data.items.some((item: { action: string }) => item.action === "user.status.changed")).toBe(true);
  });
});
