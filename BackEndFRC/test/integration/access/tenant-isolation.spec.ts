import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AccessPolicyService } from "../../../src/access/access-policy.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("tenant isolation", () => {
  let prisma: PrismaService;
  let policy: AccessPolicyService;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    policy = new AccessPolicyService(prisma);
  });
  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("hides merchant B and its stores from staff belonging to merchant A", async () => {
    const staff = await prisma.user.create({
      data: {
        email: "staff-a@campus.edu.vn",
        displayName: "Staff A",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "MERCHANT" } },
      },
    });
    const merchantA = await prisma.merchant.create({
      data: {
        legalName: "Merchant A",
        displayName: "Merchant A",
        contactEmail: "merchant-a@campus.edu.vn",
      },
    });
    const merchantB = await prisma.merchant.create({
      data: {
        legalName: "Merchant B",
        displayName: "Merchant B",
        contactEmail: "merchant-b@campus.edu.vn",
      },
    });
    const membership = await prisma.merchantMembership.create({
      data: {
        merchantId: merchantA.id,
        userId: staff.id,
        role: "STAFF",
        status: "ACTIVE",
      },
    });
    const storeA = await prisma.store.create({
      data: {
        merchantId: merchantA.id,
        code: "A1",
        name: "Store A",
        slug: "tenant-store-a",
        addressLine: "A street",
        district: "Thu Duc",
        city: "Ho Chi Minh City",
      },
    });
    const storeB = await prisma.store.create({
      data: {
        merchantId: merchantB.id,
        code: "B1",
        name: "Store B",
        slug: "tenant-store-b",
        addressLine: "B street",
        district: "Thu Duc",
        city: "Ho Chi Minh City",
      },
    });
    await prisma.membershipStore.create({
      data: { membershipId: membership.id, storeId: storeA.id },
    });

    await expect(
      policy.requireStoreAccess(staff.id, storeA.id),
    ).resolves.toMatchObject({ storeId: storeA.id, role: "STAFF" });
    await expect(
      policy.requireMerchantAccess(staff.id, merchantB.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    await expect(
      policy.requireStoreAccess(staff.id, storeB.id),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});
