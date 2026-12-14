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
  let otherToken: string;
  let otherNotificationId: string;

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
    const other = await prisma.user.create({ data: { email: "notification-other@example.com", displayName: "Other", status: "ACTIVE", emailVerifiedAt: new Date() } });
    const otherSession = await prisma.refreshSession.create({ data: { userId: other.id, tokenHash: "notifications-other-e2e", expiresAt: new Date(Date.now() + 3600000) } });
    otherToken = await app.get(TokenService).issueAccessToken({ sub: other.id, sid: otherSession.id, roles: [] });
    otherNotificationId = (await prisma.notification.create({ data: { userId: other.id, channel: "IN_APP", type: "demo", title: "Other", body: "Other account" } })).id;
  });

  afterAll(async () => { if (app !== undefined) await app.close(); if (prisma !== undefined) await prisma.$disconnect(); });

  it("lists/reads inbox items and registers/deactivates a device", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const list = await request(app.getHttpServer()).get("/api/v1/me/notifications").set(auth).expect(200);
    expect(list.body.data.unreadCount).toBe(1);
    expect(list.body.data.items.map((item: { id: string }) => item.id)).toEqual([notificationId]);
    await request(app.getHttpServer()).patch(`/api/v1/me/notifications/${notificationId}/read`).set(auth).expect(200);
    const device = await request(app.getHttpServer()).post("/api/v1/me/devices").set(auth).send({ token: "fcm-device-token-demo", platform: "ANDROID" }).expect(201);
    await request(app.getHttpServer()).delete(`/api/v1/me/devices/${device.body.data.id}`).set(auth).expect(200);
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { id: device.body.data.id as string } })).isActive).toBe(false);
  });

  it("scopes cursors and updates to the signed-in account, including read-all", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const api = request(app.getHttpServer());
    await api.get("/api/v1/me/notifications").expect(401);
    await api.patch(`/api/v1/me/notifications/${otherNotificationId}/read`).set(auth).expect(404);
    await api.get(`/api/v1/me/notifications?cursor=${otherNotificationId}`).set(auth).expect(404);
    await api.get("/api/v1/me/notifications?cursor=not-a-uuid").set(auth).expect(400);
    await api.patch(`/api/v1/me/notifications/${notificationId}/read`).set(auth).expect(200);
    const now = new Date();
    await prisma.notification.createMany({ data: ["First", "Second"].map(title => ({
      userId, title, type: "demo", body: "Inbox", channel: "IN_APP" as const, createdAt: now,
    })) });
    const first = await api.get("/api/v1/me/notifications?limit=1").set(auth).expect(200);
    const second = await api.get(`/api/v1/me/notifications?limit=1&cursor=${first.body.data.nextCursor}`).set(auth).expect(200);
    expect(first.body.data.unreadCount).toBe(2);
    expect(first.body.data.items[0].id).not.toBe(second.body.data.items[0].id);
    expect([first.body.data.items[0].title, second.body.data.items[0].title].sort()).toEqual(["First", "Second"]);
    const readAll = await api.patch("/api/v1/me/notifications/read-all").set(auth).expect(200);
    expect(readAll.body.data.count).toBe(2);
    const unread = await api.get("/api/v1/me/notifications/unread-count").set(auth).expect(200);
    expect(unread.body.data.unreadCount).toBe(0);
    const other = await api.get("/api/v1/me/notifications/unread-count").set({ Authorization: `Bearer ${otherToken}` }).expect(200);
    expect(other.body.data.unreadCount).toBe(1);
  });

  it("validates device tokens and transfers an installation to the current account", async () => {
    const api = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${token}` };
    const otherAuth = { Authorization: `Bearer ${otherToken}` };
    await api.post("/api/v1/me/devices").set(auth).send({ token: "short", platform: "OTHER" }).expect(400);
    const payload = { token: "fcm-device-account-switch", platform: "IOS" };
    const first = await api.post("/api/v1/me/devices").set(auth).send(payload).expect(201);
    const second = await api.post("/api/v1/me/devices").set(otherAuth).send(payload).expect(201);
    expect(second.body.data.id).toBe(first.body.data.id);
    await api.delete(`/api/v1/me/devices/${first.body.data.id}`).set(auth).expect(404);
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { token: payload.token } })).isActive).toBe(true);
    await api.delete(`/api/v1/me/devices/${first.body.data.id}`).set(otherAuth).expect(200);
    expect((await prisma.deviceToken.findUniqueOrThrow({ where: { token: payload.token } })).isActive).toBe(false);
  });
});
