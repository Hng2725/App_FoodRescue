import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import type { GlobalRole } from "../../../src/generated/prisma/enums";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";
const listPath = "/api/v1/me/store-cancellation-policies";
const updatePath = (storeId: string) => `/api/v1/stores/${storeId}/cancellation-policy`;

describe("store cancellation policy API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const authorization: Record<string, string> = {};
  let mainStoreId: string;
  let dormStoreId: string;
  let deletedStoreId: string;
  let otherStoreId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    app = await createTestApp({ databaseHealth: { check: async () => ({ status: "up" }) } });

    const makeUser = async (name: string, roles: GlobalRole[], verified = true) => {
      const user = await prisma.user.create({ data: {
        email: `${name}@cancellation-policy.test`, displayName: name, status: "ACTIVE",
        emailVerifiedAt: verified ? new Date() : null, roles: { create: roles.map(role => ({ role })) },
      } });
      const session = await prisma.refreshSession.create({ data: {
        userId: user.id, tokenHash: `cancellation-policy-${name}`, expiresAt: new Date(Date.now() + 60 * 60_000),
      } });
      authorization[name] = `Bearer ${await app.get(TokenService).issueAccessToken({ sub: user.id, sid: session.id, roles })}`;
      return user.id;
    };
    const owner = await makeUser("owner", ["BUYER", "MERCHANT"]);
    const anotherOwner = await makeUser("another-owner", ["MERCHANT"]);
    const manager = await makeUser("manager", ["MERCHANT"]);
    const staff = await makeUser("staff", ["MERCHANT"]);
    const removedOwner = await makeUser("removed-owner", ["MERCHANT"]);
    const unverifiedOwner = await makeUser("unverified-owner", ["MERCHANT"], false);
    const ownerWithoutStore = await makeUser("owner-without-store", ["MERCHANT"]);
    await makeUser("admin", ["ADMIN"]);
    await makeUser("buyer", ["BUYER"]);

    const merchant = await prisma.merchant.create({ data: {
      legalName: "Canteen Company", displayName: "Campus Canteen", contactEmail: "canteen@cancellation-policy.test",
      memberships: { create: [
        { userId: owner, role: "OWNER" }, { userId: unverifiedOwner, role: "OWNER" },
        { userId: removedOwner, role: "OWNER", status: "REMOVED", removedAt: new Date() },
      ] },
    } });
    const otherMerchant = await prisma.merchant.create({ data: {
      legalName: "Other Company", displayName: "Other Merchant", contactEmail: "other@cancellation-policy.test",
      memberships: { create: [{ userId: anotherOwner, role: "OWNER" }, { userId: owner, role: "MANAGER" }] },
    } });
    await prisma.merchant.create({ data: {
      legalName: "Empty Company", displayName: "Empty Canteen", contactEmail: "empty@cancellation-policy.test",
      memberships: { create: [{ userId: ownerWithoutStore, role: "OWNER" }] },
    } });
    const makeStore = (merchantId: string, code: string, name: string, deletedAt?: Date) => prisma.store.create({ data: {
      merchantId, code, name, deletedAt, slug: `cancellation-policy-${code}`, addressLine: "1 Campus Road", city: "Ho Chi Minh City",
    } });
    mainStoreId = (await makeStore(merchant.id, "main", "Main Branch")).id;
    dormStoreId = (await makeStore(merchant.id, "dorm", "Dorm Branch")).id;
    deletedStoreId = (await makeStore(merchant.id, "deleted", "Deleted Branch", new Date())).id;
    otherStoreId = (await makeStore(otherMerchant.id, "other", "Other Branch")).id;
    await prisma.merchantMembership.create({ data: {
      userId: manager, merchantId: merchant.id, role: "MANAGER", storeAccess: { create: { storeId: mainStoreId } },
    } });
    await prisma.merchantMembership.create({ data: {
      userId: staff, merchantId: merchant.id, role: "STAFF", storeAccess: { create: { storeId: mainStoreId } },
    } });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("lists only live owned stores and keeps each branch policy independent", async () => {
    const api = request(app.getHttpServer());
    const initial = await api.get(listPath).set("Authorization", authorization.owner!).expect(200);
    const main = { storeId: mainStoreId, storeName: "Main Branch", merchantName: "Campus Canteen", cutoffMinutes: 30 };
    const dorm = { storeId: dormStoreId, storeName: "Dorm Branch", merchantName: "Campus Canteen", cutoffMinutes: 30 };
    expect(initial.body.data.items).toEqual([dorm, main]);
    expect(initial.body.meta.requestId).toEqual(expect.any(String));

    const updated = await api.put(updatePath(mainStoreId)).set("Authorization", authorization.owner!)
      .send({ cutoffMinutes: 0 }).expect(200);
    expect(updated.body.data).toEqual({ ...main, cutoffMinutes: 0 });
    const reloaded = await api.get(listPath).set("Authorization", authorization.owner!).expect(200);
    expect(reloaded.body.data.items).toEqual([dorm, { ...main, cutoffMinutes: 0 }]);
    expect(await prisma.store.findUnique({ where: { id: dormStoreId }, select: { buyerCancellationCutoffMinutes: true } }))
      .toEqual({ buyerCancellationCutoffMinutes: null });

    const empty = await api.get(listPath).set("Authorization", authorization["owner-without-store"]!).expect(200);
    expect(empty.body.data.items).toEqual([]);
  });

  it("requires a verified session with current owner membership and scopes writes by merchant", async () => {
    const api = request(app.getHttpServer());
    await api.get(listPath).expect(401);
    await api.put(updatePath(mainStoreId)).send({ cutoffMinutes: 10 }).expect(401);
    await api.get(listPath).set("Authorization", authorization["unverified-owner"]!).expect(401);
    for (const name of ["manager", "staff", "removed-owner", "admin", "buyer"]) {
      await api.get(listPath).set("Authorization", authorization[name]!).expect(403);
      await api.put(updatePath(mainStoreId)).set("Authorization", authorization[name]!)
        .send({ cutoffMinutes: 10 }).expect(403);
    }
    await api.put(updatePath(mainStoreId)).set("Authorization", authorization["another-owner"]!)
      .send({ cutoffMinutes: 10 }).expect(404);
    await api.put(updatePath(otherStoreId)).set("Authorization", authorization.owner!)
      .send({ cutoffMinutes: 10 }).expect(404);
    await api.put(updatePath(deletedStoreId)).set("Authorization", authorization.owner!)
      .send({ cutoffMinutes: 10 }).expect(404);
    await api.patch(`/api/v1/stores/${mainStoreId}`).set("Authorization", authorization.manager!)
      .send({
        code: "main", name: "Main Branch", slug: "cancellation-policy-main", addressLine: "1 Campus Road",
        city: "Ho Chi Minh City", businessHours: [], buyerCancellationCutoffMinutes: 10,
      }).expect(400);
    expect(await prisma.store.findUnique({ where: { id: otherStoreId }, select: { buyerCancellationCutoffMinutes: true } }))
      .toEqual({ buyerCancellationCutoffMinutes: null });
  });

  it("validates integer cutoff minutes and accepts the upper bound", async () => {
    const api = request(app.getHttpServer());
    for (const invalid of [null, "30", 2.5, -1, 1441]) {
      await api.put(updatePath(dormStoreId)).set("Authorization", authorization.owner!)
        .send({ cutoffMinutes: invalid }).expect(400);
    }
    const updated = await api.put(updatePath(dormStoreId)).set("Authorization", authorization.owner!)
      .send({ cutoffMinutes: 1440 }).expect(200);
    expect(updated.body.data.cutoffMinutes).toBe(1440);
  });
});
