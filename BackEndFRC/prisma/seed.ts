import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { argon2id, hash } from "argon2";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString =
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  student: "00000000-0000-4000-8000-000000000002",
  merchantUser: "00000000-0000-4000-8000-000000000003",
  managerUser: "00000000-0000-4000-8000-000000000004",
  staffUser: "00000000-0000-4000-8000-000000000005",
  pendingStudent: "00000000-0000-4000-8000-000000000006",
  buyer: "00000000-0000-4000-8000-000000000007",
  merchant: "00000000-0000-4000-8000-000000000010",
  membership: "00000000-0000-4000-8000-000000000011",
  managerMembership: "00000000-0000-4000-8000-000000000012",
  staffMembership: "00000000-0000-4000-8000-000000000013",
  store: "00000000-0000-4000-8000-000000000020",
  secondStore: "00000000-0000-4000-8000-000000000021",
  plan: "00000000-0000-4000-8000-000000000030",
  offer: "00000000-0000-4000-8000-000000000040",
  secondOffer: "00000000-0000-4000-8000-000000000041",
} as const;

async function seed(): Promise<void> {
  const passwordHash = await hash("Demo@123", {
    type: argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });

  const users = [
    {
      id: ids.buyer,
      email: "buyer@example.com",
      displayName: "Demo Buyer",
      role: null,
    },
    {
      id: ids.admin,
      email: "admin@foodrescue.local",
      displayName: "FoodRescue Admin",
      role: "ADMIN" as const,
    },
    {
      id: ids.student,
      email: "student@foodrescue.local",
      displayName: "Demo Student",
      role: "STUDENT" as const,
    },
    {
      id: ids.merchantUser,
      email: "merchant@foodrescue.local",
      displayName: "Demo Merchant Owner",
      role: "MERCHANT" as const,
    },
    {
      id: ids.managerUser,
      email: "manager@foodrescue.local",
      displayName: "Demo Branch Manager",
      role: "MERCHANT" as const,
    },
    {
      id: ids.staffUser,
      email: "staff@foodrescue.local",
      displayName: "Demo Store Staff",
      role: "MERCHANT" as const,
    },
    {
      id: ids.pendingStudent,
      email: "pending.student@foodrescue.local",
      displayName: "Pending Demo Student",
      role: "STUDENT" as const,
    },
  ];

  for (const user of users) {
    const persisted = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        displayName: user.displayName,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
      create: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
    });

    const roles = user.role === null ? ["BUYER" as const] : ["BUYER" as const, user.role];
    await prisma.userRole.createMany({
      data: roles.map((role) => ({ userId: persisted.id, role })),
      skipDuplicates: true,
    });
  }

  const student = await prisma.user.findUniqueOrThrow({
    where: { email: "student@foodrescue.local" },
  });
  await prisma.studentProfile.upsert({
    where: { userId: student.id },
    update: { verification: "APPROVED" },
    create: {
      userId: student.id,
      studentCode: "FRC-DEMO-001",
      university: "FoodRescue Campus University",
      faculty: "Information Technology",
      verification: "APPROVED",
    },
  });

  const pendingStudent = await prisma.user.findUniqueOrThrow({
    where: { email: "pending.student@foodrescue.local" },
  });
  await prisma.studentProfile.upsert({
    where: { userId: pendingStudent.id },
    update: { verification: "PENDING" },
    create: {
      userId: pendingStudent.id,
      studentCode: "FRC-DEMO-002",
      university: "FoodRescue Campus University",
      faculty: "Business Administration",
      verification: "PENDING",
    },
  });

  const merchantOwner = await prisma.user.findUniqueOrThrow({
    where: { email: "merchant@foodrescue.local" },
  });
  const managerUser = await prisma.user.findUniqueOrThrow({
    where: { email: "manager@foodrescue.local" },
  });
  const staffUser = await prisma.user.findUniqueOrThrow({
    where: { email: "staff@foodrescue.local" },
  });
  const merchant = await prisma.merchant.upsert({
    where: { taxCode: "FRC-DEMO-TAX" },
    update: {
      displayName: "Green Campus Canteen",
      verification: "APPROVED",
    },
    create: {
      id: ids.merchant,
      legalName: "Green Campus Canteen Demo",
      displayName: "Green Campus Canteen",
      taxCode: "FRC-DEMO-TAX",
      contactEmail: "merchant@foodrescue.local",
      contactPhone: "0900000000",
      verification: "APPROVED",
    },
  });

  const membership = await prisma.merchantMembership.upsert({
    where: {
      merchantId_userId: { merchantId: merchant.id, userId: merchantOwner.id },
    },
    update: { role: "OWNER", status: "ACTIVE" },
    create: {
      id: ids.membership,
      merchantId: merchant.id,
      userId: merchantOwner.id,
      role: "OWNER",
      status: "ACTIVE",
    },
  });

  const managerMembership = await prisma.merchantMembership.upsert({
    where: {
      merchantId_userId: { merchantId: merchant.id, userId: managerUser.id },
    },
    update: { role: "MANAGER", status: "ACTIVE" },
    create: {
      id: ids.managerMembership,
      merchantId: merchant.id,
      userId: managerUser.id,
      role: "MANAGER",
      status: "ACTIVE",
    },
  });

  const staffMembership = await prisma.merchantMembership.upsert({
    where: {
      merchantId_userId: { merchantId: merchant.id, userId: staffUser.id },
    },
    update: { role: "STAFF", status: "ACTIVE" },
    create: {
      id: ids.staffMembership,
      merchantId: merchant.id,
      userId: staffUser.id,
      role: "STAFF",
      status: "ACTIVE",
    },
  });

  const store = await prisma.store.upsert({
    where: { slug: "green-campus-canteen-main" },
    update: { status: "ACTIVE" },
    create: {
      id: ids.store,
      merchantId: merchant.id,
      code: "MAIN",
      name: "Green Campus Canteen - Main Branch",
      slug: "green-campus-canteen-main",
      description: "Demo branch with end-of-day rescue meals.",
      phone: "0900000001",
      addressLine: "1 Campus Road",
      district: "Thu Duc",
      city: "Ho Chi Minh City",
      latitude: 10.8701,
      longitude: 106.8031,
      status: "ACTIVE",
    },
  });

  const secondStore = await prisma.store.upsert({
    where: { slug: "green-campus-canteen-dormitory" },
    update: { status: "ACTIVE" },
    create: {
      id: ids.secondStore,
      merchantId: merchant.id,
      code: "DORM",
      name: "Green Campus Canteen - Dormitory Branch",
      slug: "green-campus-canteen-dormitory",
      description: "Second demo branch near the student dormitory.",
      phone: "0900000002",
      addressLine: "2 Dormitory Road",
      district: "Thu Duc",
      city: "Ho Chi Minh City",
      latitude: 10.873,
      longitude: 106.805,
      status: "ACTIVE",
    },
  });

  await prisma.membershipStore.upsert({
    where: {
      membershipId_storeId: { membershipId: membership.id, storeId: store.id },
    },
    update: {},
    create: { membershipId: membership.id, storeId: store.id },
  });

  const storeAssignments = [
    [membership.id, secondStore.id],
    [managerMembership.id, store.id],
    [managerMembership.id, secondStore.id],
    [staffMembership.id, secondStore.id],
  ] as const;
  for (const [membershipId, storeId] of storeAssignments) {
    await prisma.membershipStore.upsert({
      where: { membershipId_storeId: { membershipId, storeId } },
      update: {},
      create: { membershipId, storeId },
    });
  }

  for (const branch of [store, secondStore]) {
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
      const isClosed = dayOfWeek === 0;
      await prisma.storeBusinessHour.upsert({
        where: { storeId_dayOfWeek: { storeId: branch.id, dayOfWeek } },
        update: {
          isClosed,
          opensAt: isClosed ? null : new Date("1970-01-01T07:00:00.000Z"),
          closesAt: isClosed ? null : new Date("1970-01-01T19:00:00.000Z"),
        },
        create: {
          storeId: branch.id,
          dayOfWeek,
          isClosed,
          opensAt: isClosed ? null : new Date("1970-01-01T07:00:00.000Z"),
          closesAt: isClosed ? null : new Date("1970-01-01T19:00:00.000Z"),
        },
      });
    }
  }

  const plan = await prisma.subscriptionPlan.upsert({
    where: { code: "DEMO_FREE" },
    update: { isActive: true },
    create: {
      id: ids.plan,
      code: "DEMO_FREE",
      name: "Demo Free",
      description: "Free development plan with realistic limits.",
      priceVnd: 0,
      durationDays: 30,
      branchLimit: 3,
      staffLimit: 10,
      offerLimitPerDay: 30,
      isActive: true,
    },
  });

  const activeSubscription = await prisma.merchantSubscription.findFirst({
    where: { merchantId: merchant.id, status: "ACTIVE" },
  });
  if (!activeSubscription) {
    const startsAt = new Date();
    const endsAt = new Date(startsAt);
    endsAt.setUTCDate(endsAt.getUTCDate() + plan.durationDays);
    await prisma.merchantSubscription.create({
      data: {
        merchantId: merchant.id,
        planId: plan.id,
        status: "ACTIVE",
        startsAt,
        endsAt,
      },
    });
  }

  const allergens = [
    ["PEANUT", "Peanut"],
    ["MILK", "Milk"],
    ["EGG", "Egg"],
    ["GLUTEN", "Gluten"],
  ] as const;
  for (const [code, name] of allergens) {
    await prisma.allergen.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
  }

  const pickupStartAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const pickupEndAt = new Date(Date.now() + 5 * 60 * 60 * 1000);
  await prisma.offer.upsert({
    where: { id: ids.offer },
    update: { pickupStartAt, pickupEndAt, status: "PUBLISHED" },
    create: {
      id: ids.offer,
      storeId: store.id,
      preparedById: membership.id,
      title: "Demo Rescue Rice Box",
      description: "A balanced surplus meal prepared today.",
      originalPriceVnd: 45_000,
      rescuePriceVnd: 20_000,
      initialQuantity: 20,
      availableQuantity: 20,
      pickupStartAt,
      pickupEndAt,
      publishAt: new Date(),
      status: "PUBLISHED",
    },
  });

  await prisma.offer.upsert({
    where: { id: ids.secondOffer },
    update: { pickupStartAt, pickupEndAt, status: "PUBLISHED" },
    create: {
      id: ids.secondOffer,
      storeId: secondStore.id,
      preparedById: staffMembership.id,
      title: "Demo Rescue Bakery Box",
      description: "Assorted surplus bread and pastries from today.",
      originalPriceVnd: 60_000,
      rescuePriceVnd: 25_000,
      initialQuantity: 12,
      availableQuantity: 12,
      pickupStartAt,
      pickupEndAt,
      publishAt: new Date(),
      status: "PUBLISHED",
    },
  });

  await prisma.systemSetting.upsert({
    where: { key: "order.cancellation_cutoff_minutes" },
    update: { value: 30 },
    create: {
      key: "order.cancellation_cutoff_minutes",
      value: 30,
      description: "Students may cancel until this many minutes before pickup.",
    },
  });
}

seed()
  .then(() => console.log("FoodRescue Campus demo data seeded."))
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
