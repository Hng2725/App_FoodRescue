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
});
