import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { MerchantRepository } from "../../../src/merchants/repositories/merchant.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("multi-branch staff persistence", () => {
  let prisma: PrismaService;
  let repository: MerchantRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new MerchantRepository(prisma);
  });
  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("assigns only same-tenant stores and transfers ownership atomically", async () => {
    const [owner, staff] = await Promise.all([
      prisma.user.create({
        data: { email: "owner-multi@campus.edu.vn", displayName: "Owner" },
      }),
      prisma.user.create({
        data: { email: "staff-multi@campus.edu.vn", displayName: "Staff" },
      }),
    ]);
    const merchant = await repository.createMerchantWithOwner(owner.id, {
      legalName: "Multi Merchant",
      displayName: "Multi Merchant",
      contactEmail: "multi@campus.edu.vn",
    });
    const otherMerchant = await prisma.merchant.create({
      data: {
        legalName: "Other Merchant",
        displayName: "Other Merchant",
        contactEmail: "other-multi@campus.edu.vn",
      },
    });
    const membership = await prisma.merchantMembership.create({
      data: { merchantId: merchant.id, userId: staff.id, role: "STAFF" },
    });
    const makeStore = (merchantId: string, code: string) =>
      prisma.store.create({
        data: {
          merchantId,
          code,
          name: code,
          slug: `multi-${code.toLowerCase()}`,
          addressLine: `${code} street`,
          city: "Ho Chi Minh City",
        },
      });
    const [storeA, foreignStore] = await Promise.all([
      makeStore(merchant.id, "A1"),
      makeStore(otherMerchant.id, "B1"),
    ]);

    await expect(
      repository.assignStores(merchant.id, membership.id, [storeA.id]),
    ).resolves.toMatchObject({ id: membership.id });
    await expect(
      repository.assignStores(merchant.id, membership.id, [foreignStore.id]),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    await repository.transferOwnership(merchant.id, owner.id, membership.id);
    const members = await prisma.merchantMembership.findMany({
      where: { merchantId: merchant.id },
      orderBy: { userId: "asc" },
    });
    expect(members.map((member) => member.role).sort()).toEqual([
      "MANAGER",
      "OWNER",
    ]);
    const oldOwner = members.find((member) => member.userId === owner.id)!;
    await expect(
      repository.removeMember(merchant.id, membership.id, new Date()),
    ).rejects.toMatchObject({ code: "LAST_OWNER_REQUIRED", status: 409 });
    await expect(
      repository.removeMember(merchant.id, oldOwner.id, new Date()),
    ).resolves.toMatchObject({ status: "REMOVED" });
  });
});
