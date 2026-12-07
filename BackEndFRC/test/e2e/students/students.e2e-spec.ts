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

describe("student profile HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;
  let documentFileId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    const student = await prisma.user.create({
      data: {
        email: "student-profile@campus.edu.vn",
        displayName: "Profile Student",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        roles: { create: { role: "STUDENT" } },
        studentProfile: { create: {} },
      },
    });
    const file = await prisma.storedFile.create({
      data: {
        storageProvider: "supabase",
        bucket: "private-documents",
        objectKey: `users/${student.id}/student-document/card.pdf`,
        originalName: "card.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        checksum: "student-card-checksum",
        visibility: "PRIVATE",
        category: "STUDENT_DOCUMENT",
      },
    });
    documentFileId = file.id;
    app = await createTestApp({
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
    const session = await prisma.refreshSession.create({
      data: {
        userId: student.id,
        tokenHash: "student-profile-session",
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    accessToken = await app.get(TokenService).issueAccessToken({
      sub: student.id,
      sid: session.id,
      roles: ["STUDENT"],
    });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("reads and updates only the authenticated student's profiles", async () => {
    await request(app.getHttpServer())
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ displayName: "Updated Student", phone: "0900000000" })
      .expect(200);
    const profile = await request(app.getHttpServer())
      .patch("/api/v1/students/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        studentCode: "SV-001",
        university: "Campus University",
        faculty: "Information Technology",
      })
      .expect(200);
    expect(profile.body.data.profile).toMatchObject({
      studentCode: "SV-001",
      university: "Campus University",
    });
  });

  it("keeps verification history append-only and permits one pending request", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/students/me/verifications")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ documentFileId })
      .expect(201);
    const duplicate = await request(app.getHttpServer())
      .post("/api/v1/students/me/verifications")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ documentFileId })
      .expect(409);
    expect(duplicate.body.error.code).toBe("VERIFICATION_ALREADY_PENDING");

    const history = await request(app.getHttpServer())
      .get("/api/v1/students/me/verifications")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    expect(history.body.data.items).toHaveLength(1);
  });

  it("returns an empty impact summary before any completed order", async () => {
    const impact = await request(app.getHttpServer())
      .get("/api/v1/students/me/impact")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    expect(impact.body.data).toEqual({
      completedOrders: 0,
      rescuedItems: 0,
      savedVnd: 0,
    });
  });
});
