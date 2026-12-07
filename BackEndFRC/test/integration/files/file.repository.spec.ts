import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { FileRepository } from "../../../src/files/repositories/file.repository";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

describe("FileRepository", () => {
  let prisma: PrismaService;
  let repository: FileRepository;

  beforeAll(async () => {
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    repository = new FileRepository(prisma);
  });
  beforeEach(async () => resetTestDatabase(prisma, databaseUrl));
  afterAll(async () => prisma.$disconnect());

  it("persists verified metadata and maps bigint size to a JSON-safe number", async () => {
    const file = await repository.create({
      storageProvider: "supabase",
      bucket: "private-documents",
      objectKey: "users/user-1/student-document/document.pdf",
      originalName: "document.pdf",
      mimeType: "application/pdf",
      sizeBytes: 10_240,
      checksum: "sha256-document",
      visibility: "PRIVATE",
      category: "STUDENT_DOCUMENT",
    });

    expect(file.sizeBytes).toBe(10_240);
    expect(typeof file.sizeBytes).toBe("number");
    await expect(repository.findByObjectKey(file.objectKey)).resolves.toEqual(file);
    await expect(repository.findById(file.id)).resolves.toEqual(file);
  });
});
