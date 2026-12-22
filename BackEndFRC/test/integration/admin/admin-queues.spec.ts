import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AdminRepository } from "../../../src/admin/repositories/admin.repository";
import { AuditService } from "../../../src/common/audit/audit.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl = "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("Admin queues", () => {
  let prisma: PrismaService;
  let repository: AdminRepository;
  let adminId: string;
  let verificationId: string;

  beforeAll(async () => {
    prisma = new PrismaService(new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }));
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const admin = await prisma.user.create({ data: { email: "queue-admin@campus.edu.vn", displayName: "Admin", status: "ACTIVE", roles: { create: { role: "ADMIN" } } } });
    adminId = admin.id;
    const student = await prisma.user.create({ data: { email: "queue-student@campus.edu.vn", displayName: "Student", status: "ACTIVE", roles: { create: { role: "STUDENT" } }, studentProfile: { create: {} } } });
    const file = await prisma.storedFile.create({ data: { storageProvider: "fake", bucket: "private", objectKey: `users/${student.id}/student-document/card.pdf`, originalName: "card.pdf", mimeType: "application/pdf", sizeBytes: 1000, visibility: "PRIVATE", category: "STUDENT_DOCUMENT" } });
    verificationId = (await prisma.studentVerification.create({ data: { studentId: student.id, documentFileId: file.id } })).id;
    repository = new AdminRepository(prisma, new AuditService());
  });

  afterAll(async () => prisma.$disconnect());

  it("allows one pending decision and writes audit in the transaction", async () => {
    expect(await repository.studentQueue()).toHaveLength(1);
    await repository.reviewStudent(adminId, verificationId, "APPROVED");
    await expect(repository.reviewStudent(adminId, verificationId, "APPROVED")).rejects.toMatchObject({ status: 409 });
    expect(await prisma.auditLog.count({ where: { entityId: verificationId, action: "student.verification.reviewed" } })).toBe(1);
  });

  it("serializes concurrent report moderation, applies hideTarget and records one audit entry", async () => {
    const buyer = await prisma.user.create({ data: { email: "queue-buyer@example.com", displayName: "Buyer", status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: "BUYER" } } } });
    const merchant = await prisma.merchant.create({ data: { legalName: "Queue Merchant", displayName: "Queue Merchant", contactEmail: "queue-merchant@example.com" } });
    const store = await prisma.store.create({ data: { merchantId: merchant.id, code: "MAIN", name: "Queue Store", slug: "queue-store", addressLine: "Campus", city: "HCM", status: "ACTIVE" } });
    const offer = await prisma.offer.create({ data: { storeId: store.id, title: "Reported Offer", originalPriceVnd: 30000, rescuePriceVnd: 15000, initialQuantity: 2, availableQuantity: 2, pickupStartAt: new Date(Date.now() + 60_000), pickupEndAt: new Date(Date.now() + 3_600_000), status: "PUBLISHED", publishAt: new Date() } });
    const order = await prisma.order.create({ data: { orderNumber: "FRC-QUEUE-MOD", buyerId: buyer.id, storeId: store.id, idempotencyKey: "queue-mod", requestFingerprint: "q".repeat(64), subtotalVnd: 15000, discountVnd: 0, totalVnd: 15000, status: "COMPLETED", pickupCodeHash: "hash", pickupCodeLast4: "1234", pickupWindowStartAt: offer.pickupStartAt, pickupWindowEndAt: offer.pickupEndAt, completedAt: new Date() } });
    const review = await prisma.review.create({ data: { orderId: order.id, authorId: buyer.id, storeId: store.id, rating: 1, comment: "Spam content" } });
    const reviewReport = await prisma.report.create({ data: { reporterId: buyer.id, reviewId: review.id, category: "SPAM", description: "Hide spam review" } });
    const offerReport = await prisma.report.create({ data: { reporterId: buyer.id, offerId: offer.id, category: "MISLEADING", description: "Hide misleading offer" } });

    const queue = await repository.reportQueue(undefined, 1);
    expect(queue.items).toHaveLength(1);
    expect(queue.nextCursor).toBe(queue.items[0]!.id);

    const results = await Promise.allSettled([
      repository.moderateReport(adminId, reviewReport.id, "RESOLVED", "Confirmed spam", true),
      repository.moderateReport(adminId, reviewReport.id, "DISMISSED", "Competing decision", false),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(results.filter(({ status }) => status === "rejected")).toHaveLength(1);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({ reason: { status: 409 } });
    expect(await prisma.auditLog.count({ where: { entityId: reviewReport.id, action: "report.moderated" } })).toBe(1);

    await repository.moderateReport(adminId, offerReport.id, "RESOLVED", "Cancelled unsafe offer", true);
    const updatedOffer = await prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
    expect(updatedOffer.status).toBe("CANCELLED");
  });
});
