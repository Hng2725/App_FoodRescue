import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountRecoveryService } from "../../../src/auth/account-recovery.service";
import { AuthRepository } from "../../../src/auth/repositories/auth.repository";
import { createTestApp } from "../../helpers/create-test-app";

interface UserRecord {
  id: string;
  email: string;
  passwordHash: string | null;
  displayName: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "DELETED";
  emailVerifiedAt: Date | null;
  roles: Array<"BUYER" | "STUDENT" | "MERCHANT" | "ADMIN">;
}

interface SessionRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBySessionId: string | null;
  reuseDetectedAt: Date | null;
  userAgent: string | null;
  ipAddress: string | null;
}

class E2eAuthRepository {
  readonly users: UserRecord[] = [];
  readonly sessions: SessionRecord[] = [];
  private nextUserId = 1;
  private nextSessionId = 1;

  async findUserByEmail(email: string) {
    return this.users.find((user) => user.email === email) ?? null;
  }

  async findUserById(id: string) {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async createPendingBuyer(input: {
    email: string;
    passwordHash: string;
    displayName: string;
  }) {
    const user: UserRecord = {
      id: `user-${this.nextUserId++}`,
      ...input,
      status: "PENDING",
      emailVerifiedAt: null,
      roles: ["BUYER"],
    };
    this.users.push(user);
    return user;
  }

  async touchLastLogin(): Promise<void> {}

  async createRefreshSession(
    input: Omit<
      SessionRecord,
      "id" | "revokedAt" | "replacedBySessionId" | "reuseDetectedAt"
    >,
  ) {
    const session: SessionRecord = {
      id: `session-${this.nextSessionId++}`,
      ...input,
      revokedAt: null,
      replacedBySessionId: null,
      reuseDetectedAt: null,
    };
    this.sessions.push(session);
    return session;
  }

  async findRefreshSessionByTokenHash(tokenHash: string) {
    const session = this.sessions.find((item) => item.tokenHash === tokenHash);
    if (session === undefined) return null;
    const user = await this.findUserById(session.userId);
    return user === null ? null : { ...session, user };
  }

  async findRefreshSessionById(id: string) {
    const session = this.sessions.find((item) => item.id === id);
    if (session === undefined) return null;
    const user = await this.findUserById(session.userId);
    return user === null ? null : { ...session, user };
  }

  async rotateRefreshSession(input: {
    currentSessionId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    rotatedAt: Date;
  }) {
    const current = this.sessions.find(
      (session) => session.id === input.currentSessionId,
    );
    if (
      current === undefined ||
      current.revokedAt !== null ||
      current.replacedBySessionId !== null ||
      current.expiresAt <= input.rotatedAt
    ) {
      return null;
    }
    const replacement = await this.createRefreshSession({
      userId: current.userId,
      familyId: current.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
    });
    current.revokedAt = input.rotatedAt;
    current.replacedBySessionId = replacement.id;
    return replacement;
  }

  async markRefreshFamilyCompromised(
    familyId: string,
    _reusedSessionId: string,
    detectedAt: Date,
  ): Promise<void> {
    for (const session of this.sessions.filter(
      (item) => item.familyId === familyId,
    )) {
      session.revokedAt = detectedAt;
      session.reuseDetectedAt = detectedAt;
    }
  }

  async revokeRefreshSession(id: string, revokedAt: Date): Promise<void> {
    const session = this.sessions.find((item) => item.id === id);
    if (session !== undefined) session.revokedAt ??= revokedAt;
  }

  async revokeRefreshFamily(familyId: string, _userId: string, revokedAt: Date): Promise<void> {
    for (const session of this.sessions.filter((item) => item.familyId === familyId)) {
      session.revokedAt ??= revokedAt;
    }
  }

  async revokeAllRefreshSessions(
    userId: string,
    revokedAt: Date,
  ): Promise<void> {
    for (const session of this.sessions.filter(
      (item) => item.userId === userId,
    )) {
      session.revokedAt ??= revokedAt;
    }
  }

  activate(email: string): void {
    const user = this.users.find((item) => item.email === email);
    if (user === undefined) throw new Error("Test user was not registered");
    user.status = "ACTIVE";
    user.emailVerifiedAt = new Date();
  }
}

describe("credentials authentication HTTP API", () => {
  let app: INestApplication;
  const repository = new E2eAuthRepository();
  const credentials = {
    email: "buyer@example.com",
    password: "StrongPass123!",
  };

  beforeAll(async () => {
    app = await createTestApp({
      databaseHealth: { check: async () => ({ status: "up" as const }) },
      providerOverrides: [
        { token: AuthRepository, value: repository },
        {
          token: AccountRecoveryService,
          value: { sendEmailVerification: async () => undefined },
        },
      ],
    });
  });

  afterAll(async () => {
    if (app !== undefined) await app.close();
  });

  it("registers a pending buyer and rejects a case-insensitive duplicate", async () => {
    const registered = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "  Buyer@Example.COM ",
        password: credentials.password,
        displayName: "Campus Student",
      })
      .expect(201);

    expect(registered.body).toMatchObject({
      data: {
        user: {
          email: credentials.email,
          status: "PENDING",
          roles: ["BUYER"],
        },
      },
      meta: { requestId: expect.any(String) },
    });
    expect(JSON.stringify(registered.body)).not.toContain("passwordHash");
    expect(JSON.stringify(registered.body)).not.toContain("accessToken");

    const duplicate = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "BUYER@example.com",
        password: credentials.password,
        displayName: "Duplicate",
      })
      .expect(409);
    expect(duplicate.body).toMatchObject({
      error: { code: "EMAIL_ALREADY_EXISTS" },
      meta: { requestId: expect.any(String) },
    });
  });

  it("denies login until the email-verified account is active", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(403);
    expect(response.body).toMatchObject({
      error: { code: "AUTH_ACCOUNT_INACTIVE" },
    });
  });

  it("returns the same public credential error for a bad password and unknown email", async () => {
    repository.activate(credentials.email);
    const badPassword = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ ...credentials, password: "WrongPass123!" })
      .expect(401);
    const unknownEmail = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ ...credentials, email: "missing@campus.edu.vn" })
      .expect(401);

    expect(badPassword.body.error).toEqual(unknownEmail.body.error);
    expect(badPassword.body.error).toEqual({
      code: "AUTH_INVALID_CREDENTIALS",
      message: "Email or password is incorrect",
    });
  });

  it("supports login, me, rotation and revokes the family on replay", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const firstAccessToken = login.body.data.tokens.accessToken as string;
    const firstRefreshToken = login.body.data.tokens.refreshToken as string;

    const me = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${firstAccessToken}`)
      .expect(200);
    expect(me.body.data.user.email).toBe(credentials.email);

    const refreshed = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: firstRefreshToken })
      .expect(200);
    const secondAccessToken = refreshed.body.data.tokens.accessToken as string;
    expect(refreshed.body.data.tokens.refreshToken).not.toBe(firstRefreshToken);

    const replay = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: firstRefreshToken })
      .expect(401);
    expect(replay.body.error.code).toBe("AUTH_SESSION_REVOKED");

    const compromised = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${secondAccessToken}`)
      .expect(401);
    expect(compromised.body.error.code).toBe("AUTH_SESSION_REVOKED");
  });

  it("invalidates the access session on logout", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const accessToken = login.body.data.tokens.accessToken as string;

    await request(app.getHttpServer())
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(401);
  });

  it("invalidates every user session on logout-all", async () => {
    const first = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const second = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const firstAccessToken = first.body.data.tokens.accessToken as string;
    const secondAccessToken = second.body.data.tokens.accessToken as string;

    await request(app.getHttpServer())
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${firstAccessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${secondAccessToken}`)
      .expect(401);
  });

  it("keeps browser refresh tokens in a cookie and revokes the rotated session", async () => {
    const origin = "http://localhost:5173";
    const agent = request.agent(app.getHttpServer());
    const login = await agent.post("/api/v1/auth/web/login")
      .set("Origin", origin).send(credentials).expect(200);
    const cookie = String(login.headers["set-cookie"]?.[0]);
    expect(cookie).toMatch(/^frc_refresh=/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/api/v1/auth/web");
    expect(login.body.data).toMatchObject({ accessToken: expect.any(String), accessExpiresInSeconds: 900 });
    expect(JSON.stringify(login.body)).not.toContain("refreshToken");

    const rotated = await agent.post("/api/v1/auth/web/refresh")
      .set("Origin", origin).expect(200);
    const bearer = "Bearer " + rotated.body.data.accessToken;
    expect(rotated.headers["set-cookie"]?.[0]).not.toBe(cookie);
    await agent.get("/api/v1/admin/dashboard").set("Authorization", bearer).expect(403);
    await agent.post("/api/v1/auth/web/logout").set("Origin", origin).expect(200);
    await agent.post("/api/v1/auth/web/refresh").set("Origin", origin).expect(401);
    await agent.get("/api/v1/auth/me").set("Authorization", bearer).expect(401);
  });

  it("rejects browser session changes from an untrusted or missing origin", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/web/login")
      .set("Origin", "https://example.org").send(credentials).expect(403);
    await request(app.getHttpServer()).post("/api/v1/auth/web/refresh").expect(403);
  });

  it("returns the standard rate-limit envelope", async () => {
    const responses = [];
    for (let index = 0; index < 9; index += 1) {
      responses.push(
        await request(app.getHttpServer())
          .post("/api/v1/auth/login")
          .send({ ...credentials, password: "WrongPass123!" }),
      );
    }
    const limited = responses.find((response) => response.status === 429);
    expect(limited?.body).toMatchObject({
      error: { code: "RATE_LIMITED", message: "Too many requests" },
      meta: { requestId: expect.any(String) },
    });
  });
});
