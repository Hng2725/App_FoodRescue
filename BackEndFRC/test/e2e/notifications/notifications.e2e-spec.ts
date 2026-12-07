import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("notification HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let userId: string;
  let notificationId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const user = await prisma.user.create({ data: { email: "notifications-e2e@campus.edu.vn", displayName: "Notify", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    userId = user.id;
    notificationId = (await prisma.notification.create({ data: { userId, channel: "IN_APP", type: "demo", title: "Demo", body: "Demo notification", status: "SENT", dedupeKey: "notification-e2e" } })).id;
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" as const }) } });
    const session = await prisma.refreshSession.create({ data: { userId, tokenHash: "notifications-e2e", expiresAt: new Date(Date.now() + 3600000) } });
    token = await app.get(TokenService).issueAccessToken({ sub: userId, sid: session.id, roles: ["STUDENT"] });
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("lists/reads inbox items and registers/deactivates a device", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const list = await request(app.getHttpServer()).get("/api/v1/me/notifications").set(auth).expect(200);
    expect(list.body.data.unreadCount).toBe(1);
    await request(app.getHttpServer()).patch(`/api/v1/me/notifications/${notificationId}/read`).set(auth).expect(200);
    const device = await request(app.getHttpServer()).post("/api/v1/me/devices").set(auth).send({ token: "fcm-device-token-demo", platform: "ANDROID" }).expect(201);
    await request(app.getHttpServer()).delete(`/api/v1/me/devices/${device.body.data.id}`).set(auth).expect(200);
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { id: device.body.data.id as string } })).isActive).toBe(false);
  });
});
