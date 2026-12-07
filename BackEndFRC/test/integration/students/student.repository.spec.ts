import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { StudentRepository } from "../../../src/students/repositories/student.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("StudentRepository", () => {
  let prisma: PrismaService;
  let repository: StudentRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new StudentRepository(prisma);
  });
  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("counts only completed orders using immutable item price snapshots", async () => {
    const student = await prisma.user.create({
      data: {
        email: "impact@campus.edu.vn",
        displayName: "Impact Student",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "STUDENT" } },
        studentProfile: { create: {} },
      },
    });
    const merchant = await prisma.merchant.create({
      data: {
        legalName: "Impact Merchant",
        displayName: "Impact Merchant",
        contactEmail: "impact-merchant@campus.edu.vn",
      },
    });
    const store = await prisma.store.create({
      data: {
        merchantId: merchant.id,
        code: "IMPACT",
        name: "Impact Store",
        slug: "impact-store",
        addressLine: "Impact street",
        district: "Thu Duc",
        city: "Ho Chi Minh City",
      },
    });
    const offer = await prisma.offer.create({
      data: {
        storeId: store.id,
        title: "Impact Meal",
        originalPriceVnd: 50_000,
        rescuePriceVnd: 20_000,
        initialQuantity: 10,
        availableQuantity: 10,
        pickupStartAt: new Date(Date.now() + 60_000),
        pickupEndAt: new Date(Date.now() + 120_000),
      },
    });
    const makeOrder = (number: string, status: "COMPLETED" | "CONFIRMED") =>
      prisma.order.create({
        data: {
          orderNumber: number,
          studentId: student.id,
          storeId: store.id,
          idempotencyKey: number,
          requestFingerprint: number.padEnd(64, "0"),
          subtotalVnd: 40_000,
          totalVnd: 40_000,
          status,
          pickupCodeHash: "hash",
          pickupCodeLast4: "1234",
          pickupWindowStartAt: new Date(Date.now() + 60_000),
          pickupWindowEndAt: new Date(Date.now() + 120_000),
          items: {
            create: {
              offerId: offer.id,
              offerTitleSnapshot: "Impact Meal",
              unitPriceVnd: 20_000,
              originalPriceVnd: 50_000,
              quantity: 2,
              lineTotalVnd: 40_000,
            },
          },
        },
      });
    await makeOrder("FRC-IMPACT-1", "COMPLETED");
    await makeOrder("FRC-IMPACT-2", "CONFIRMED");

    await expect(repository.getImpact(student.id)).resolves.toEqual({
      completedOrders: 1,
      rescuedItems: 2,
      savedVnd: 60_000,
    });
  });
});
