import { ConfigService } from "@nestjs/config";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../../src/database/prisma.service";
import { createTestApp } from "../../helpers/create-test-app";
import { resetTestDatabase } from "../../helpers/test-database";

const databaseUrl =
  "postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test?schema=public";

class CapturingEmailPort {
  verification: Array<{ email: string; token: string }> = [];
  resets: Array<{ email: string; token: string }> = [];

  async sendVerification(command: { email: string; token: string }) {
    this.verification.push(command);
  }

  async sendPasswordReset(command: { email: string; token: string }) {
    this.resets.push(command);
  }

  async sendStaffInvitation(): Promise<void> {}
}

describe("email verification and password recovery HTTP API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const email = new CapturingEmailPort();
  const credentials = {
    email: "recovery@campus.edu.vn",
    password: "StrongPass123!",
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService(
      new ConfigService({ NODE_ENV: "test", DATABASE_URL: databaseUrl }),
    );
    await prisma.$connect();
    await resetTestDatabase(prisma, databaseUrl);
    app = await createTestApp({
      providerOverrides: [
        { token: "TRANSACTIONAL_EMAIL_PORT", value: email },
      ],
      databaseHealth: { check: async () => ({ status: "up" as const }) },
    });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
    if (prisma !== undefined) await prisma.$disconnect();
  });

  it("activates a pending account exactly once with its email token", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        ...credentials,
        displayName: "Recovery Student",
      })
      .expect(201);
    expect(email.verification).toHaveLength(1);
    const token = email.verification[0]!.token;

    await request(app.getHttpServer())
      .post("/api/v1/auth/email/verify")
      .send({ token })
      .expect(200);

    const replay = await request(app.getHttpServer())
      .post("/api/v1/auth/email/verify")
      .send({ token })
      .expect(400);
    expect(replay.body.error.code).toBe("AUTH_TOKEN_ALREADY_USED");

    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
  });

  it("returns the same accepted response for known and unknown forgot-password emails", async () => {
    const known = await request(app.getHttpServer())
      .post("/api/v1/auth/password/forgot")
      .send({ email: credentials.email })
      .expect(202);
    const unknown = await request(app.getHttpServer())
      .post("/api/v1/auth/password/forgot")
      .send({ email: "unknown@campus.edu.vn" })
      .expect(202);

    expect(known.body.data).toEqual(unknown.body.data);
    expect(email.resets).toHaveLength(1);
  });

  it("uses a reset token once, changes the password and revokes active sessions", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const accessToken = login.body.data.tokens.accessToken as string;
    const resetToken = email.resets[0]!.token;

    await request(app.getHttpServer())
      .post("/api/v1/auth/password/reset")
      .send({ token: resetToken, newPassword: "NewStrongPass456!" })
      .expect(200);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(401);
    const replay = await request(app.getHttpServer())
      .post("/api/v1/auth/password/reset")
      .send({ token: resetToken, newPassword: "AnotherStrong789!" })
      .expect(400);
    expect(replay.body.error.code).toBe("AUTH_TOKEN_ALREADY_USED");

    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ ...credentials, password: "NewStrongPass456!" })
      .expect(200);
  });

  it("rejects an expired password-reset token", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/password/forgot")
      .send({ email: credentials.email })
      .expect(202);
    const token = email.resets.at(-1)!.token;
    await prisma.passwordResetToken.updateMany({
      where: { usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });

    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/password/reset")
      .send({ token, newPassword: "ExpiredStrong789!" })
      .expect(400);
    expect(response.body.error.code).toBe("AUTH_TOKEN_EXPIRED");
  });
});
