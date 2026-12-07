import {
  Controller,
  Get,
  Param,
  UseGuards,
  type INestApplication,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RequireMerchantAccess, RequireStoreAccess } from "../../../src/access/decorators/require-membership.decorator";
import { RequireRoles } from "../../../src/access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../../../src/access/guards/access-token.guard";
import { GlobalRoleGuard } from "../../../src/access/guards/global-role.guard";
import { MerchantAccessGuard } from "../../../src/access/guards/merchant-access.guard";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import type { GlobalRole } from "../../../src/generated/prisma/enums";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

@Controller("access-probes")
class AccessProbeController {
  @Get("admin")
  @RequireRoles("ADMIN")
  @UseGuards(AccessTokenGuard, GlobalRoleGuard)
  admin() {
    return { allowed: true };
  }

  @Get("merchants/:merchantId")
  @RequireMerchantAccess()
  @UseGuards(AccessTokenGuard, MerchantAccessGuard)
  merchant(@Param("merchantId") merchantId: string) {
    return { allowed: true, merchantId };
  }

  @Get("stores/:storeId")
  @RequireStoreAccess()
  @UseGuards(AccessTokenGuard, MerchantAccessGuard)
  store(@Param("storeId") storeId: string) {
    return { allowed: true, storeId };
  }
}

const databaseUrl =
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("authorization guards", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokens: TokenService;
  let merchantAId: string;
  let merchantBId: string;
  let storeA1Id: string;
  let storeA2Id: string;
  const accessTokens: Record<string, string> = {};

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);

    const createUser = (email: string, role: GlobalRole) =>
      prisma.user.create({
        data: {
          email,
          displayName: email,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          roles: { create: { role } },
        },
      });
    const [admin, student, owner, staff] = await Promise.all([
      createUser("admin-access@campus.edu.vn", "ADMIN"),
      createUser("student-access@campus.edu.vn", "STUDENT"),
      createUser("owner-access@campus.edu.vn", "MERCHANT"),
      createUser("staff-access@campus.edu.vn", "MERCHANT"),
    ]);
    const merchantA = await prisma.merchant.create({
      data: {
        legalName: "Access Merchant A",
        displayName: "Access Merchant A",
        contactEmail: "access-a@campus.edu.vn",
      },
    });
    const merchantB = await prisma.merchant.create({
      data: {
        legalName: "Access Merchant B",
        displayName: "Access Merchant B",
        contactEmail: "access-b@campus.edu.vn",
      },
    });
    merchantAId = merchantA.id;
    merchantBId = merchantB.id;
    const ownerMembership = await prisma.merchantMembership.create({
      data: { merchantId: merchantA.id, userId: owner.id, role: "OWNER" },
    });
    void ownerMembership;
    const staffMembership = await prisma.merchantMembership.create({
      data: { merchantId: merchantA.id, userId: staff.id, role: "STAFF" },
    });
    const storeA1 = await prisma.store.create({
      data: {
        merchantId: merchantA.id,
        code: "A1",
        name: "Access Store A1",
        slug: "access-store-a1",
        addressLine: "A1 street",
        district: "Thu Duc",
        city: "Ho Chi Minh City",
      },
    });
    const storeA2 = await prisma.store.create({
      data: {
        merchantId: merchantA.id,
        code: "A2",
        name: "Access Store A2",
        slug: "access-store-a2",
        addressLine: "A2 street",
        district: "Thu Duc",
        city: "Ho Chi Minh City",
      },
    });
    storeA1Id = storeA1.id;
    storeA2Id = storeA2.id;
    await prisma.membershipStore.create({
      data: { membershipId: staffMembership.id, storeId: storeA1.id },
    });

    app = await createTestApp({
      controllers: [AccessProbeController],
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
    tokens = app.get(TokenService);
    for (const [name, user, roles] of [
      ["admin", admin, ["ADMIN"]],
      ["student", student, ["STUDENT"]],
      ["owner", owner, ["MERCHANT"]],
      ["staff", staff, ["MERCHANT"]],
    ] as const) {
      const session = await prisma.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: `access-probe-${name}`,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      accessTokens[name] = await tokens.issueAccessToken({
        sub: user.id,
        sid: session.id,
        roles: [...roles],
      });
    }
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("returns 401 without an access token and 403 for the wrong global role", async () => {
    await request(app.getHttpServer()).get("/api/v1/access-probes/admin").expect(401);
    await request(app.getHttpServer())
      .get("/api/v1/access-probes/admin")
      .set("Authorization", `Bearer ${accessTokens.student}`)
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/access-probes/admin")
      .set("Authorization", `Bearer ${accessTokens.admin}`)
      .expect(200);
  });

  it("allows an Owner across their branches and assigned Staff only", async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/access-probes/stores/${storeA2Id}`)
      .set("Authorization", `Bearer ${accessTokens.owner}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/access-probes/stores/${storeA1Id}`)
      .set("Authorization", `Bearer ${accessTokens.staff}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/access-probes/stores/${storeA2Id}`)
      .set("Authorization", `Bearer ${accessTokens.staff}`)
      .expect(404);
  });

  it("hides another merchant from valid staff with 404", async () => {
    const hidden = await request(app.getHttpServer())
      .get(`/api/v1/access-probes/merchants/${merchantBId}`)
      .set("Authorization", `Bearer ${accessTokens.staff}`)
      .expect(404);
    expect(hidden.body.error.code).toBe("NOT_FOUND");

    await request(app.getHttpServer())
      .get(`/api/v1/access-probes/merchants/${merchantAId}`)
      .set("Authorization", `Bearer ${accessTokens.staff}`)
      .expect(200);
  });

  it("rechecks suspended accounts and role changes against PostgreSQL", async () => {
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin-access@campus.edu.vn" } });
    const adminRole = { userId: admin.id, role: "ADMIN" as const };
    const checkAdmin = () => request(app.getHttpServer())
      .get("/api/v1/access-probes/admin").set("Authorization", `Bearer ${accessTokens.admin}`);
    await prisma.userRole.delete({ where: { userId_role: adminRole } });
    try {
      await checkAdmin().expect(403);
      await prisma.user.update({ where: { id: admin.id }, data: { status: "SUSPENDED" } });
      await checkAdmin().expect(401);
    } finally {
      await prisma.user.update({ where: { id: admin.id }, data: { status: "ACTIVE" } });
      await prisma.userRole.create({ data: adminRole });
    }
  });
});
