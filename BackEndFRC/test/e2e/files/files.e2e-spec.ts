import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TokenService } from "../../../src/auth/token.service";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

class FakeStorageGateway {
  readonly objects = new Map<
    string,
    { mimeType: string; sizeBytes: number; checksum: string | null }
  >();

  async createSignedUpload(bucket: string, objectKey: string) {
    return {
      url: `https://storage.test/upload/${bucket}/${objectKey}`,
      token: "fake-upload-token",
      expiresAt: new Date(Date.now() + 120_000),
    };
  }

  async headObject(bucket: string, objectKey: string) {
    return this.objects.get(`${bucket}/${objectKey}`) ?? null;
  }

  async createSignedDownload(
    bucket: string,
    objectKey: string,
    expiresInSeconds: number,
  ) {
    return {
      url: `https://storage.test/download/${bucket}/${objectKey}?expires=${expiresInSeconds}`,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  async deleteObject(bucket: string, objectKey: string) {
    this.objects.delete(`${bucket}/${objectKey}`);
  }
}

describe("file HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const storage = new FakeStorageGateway();
  let ownerAccessToken: string;
  let otherAccessToken: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const createUser = (email: string) =>
      prisma.user.create({
        data: {
          email,
          displayName: email,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          roles: { create: { role: "STUDENT" } },
        },
      });
    const [owner, other] = await Promise.all([
      createUser("file-owner@campus.edu.vn"),
      createUser("file-other@campus.edu.vn"),
    ]);
    app = await createTestApp({
      providerOverrides: [{ token: "STORAGE_GATEWAY", value: storage }],
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
    const tokens = app.get(TokenService);
    const tokenFor = async (userId: string, hash: string) => {
      const session = await prisma.refreshSession.create({
        data: {
          userId,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      return tokens.issueAccessToken({
        sub: userId,
        sid: session.id,
        roles: ["STUDENT"],
      });
    };
    ownerAccessToken = await tokenFor(owner.id, "file-owner-session");
    otherAccessToken = await tokenFor(other.id, "file-other-session");
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("completes a public offer image and allows an anonymous download", async () => {
    const metadata = {
      category: "OFFER_IMAGE",
      originalName: "meal.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 2_048,
      checksum: "sha256:" + "a".repeat(64),
    };
    const intent = await request(app.getHttpServer())
      .post("/api/v1/files/upload-intents")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send(metadata)
      .expect(201);
    const objectKey = intent.body.data.objectKey as string;
    storage.objects.set(`public-assets/${objectKey}`, {
      mimeType: metadata.mimeType,
      sizeBytes: metadata.sizeBytes,
      checksum: metadata.checksum,
    });

    const completed = await request(app.getHttpServer())
      .post("/api/v1/files/complete")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send({ ...metadata, objectKey })
      .expect(201);
    const fileId = completed.body.data.id as string;

    const download = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileId}/download`)
      .expect(200);
    expect(download.body.data.url).toContain("expires=3600");
  });

  it("keeps a private student document owner-only with a five-minute URL", async () => {
    const metadata = {
      category: "STUDENT_DOCUMENT",
      originalName: "student-card.pdf",
      mimeType: "application/pdf",
      sizeBytes: 4_096,
      checksum: "sha256:" + "b".repeat(64),
    };
    const intent = await request(app.getHttpServer())
      .post("/api/v1/files/upload-intents")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send(metadata)
      .expect(201);
    const objectKey = intent.body.data.objectKey as string;
    storage.objects.set(`private-documents/${objectKey}`, {
      mimeType: metadata.mimeType,
      sizeBytes: metadata.sizeBytes,
      checksum: metadata.checksum,
    });
    const completed = await request(app.getHttpServer())
      .post("/api/v1/files/complete")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .send({ ...metadata, objectKey })
      .expect(201);
    const fileId = completed.body.data.id as string;

    await request(app.getHttpServer())
      .get(`/api/v1/files/${fileId}/download`)
      .set("Authorization", `Bearer ${otherAccessToken}`)
      .expect(404);
    const ownerDownload = await request(app.getHttpServer())
      .get(`/api/v1/files/${fileId}/download`)
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .expect(200);
    expect(ownerDownload.body.data.url).toContain("expires=300");
  });
});
