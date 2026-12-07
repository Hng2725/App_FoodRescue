import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { describe, expect, it } from "vitest";
import { AppError } from "../../../src/common/errors/app-error";
import { AuthService } from "../../../src/auth/auth.service";
import { PasswordService } from "../../../src/auth/password.service";
import { TokenService } from "../../../src/auth/token.service";

const ACCESS_SECRET = "test-access-secret-that-is-longer-than-32-characters";

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string | null;
  displayName: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "DELETED";
  emailVerifiedAt: Date | null;
  roles: Array<"STUDENT" | "MERCHANT" | "ADMIN">;
}

interface StoredSession {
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

class MemoryAuthRepository {
  readonly users: StoredUser[] = [];
  readonly sessions: StoredSession[] = [];
  compromisedFamilies: string[] = [];
  private nextUserId = 1;
  private nextSessionId = 1;

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    return this.users.find((user) => user.email === email) ?? null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async createPendingStudent(input: {
    email: string;
    passwordHash: string;
    displayName: string;
  }): Promise<StoredUser> {
    const user: StoredUser = {
      id: `user-${this.nextUserId++}`,
      email: input.email,
      passwordHash: input.passwordHash,
      displayName: input.displayName,
      status: "PENDING",
      emailVerifiedAt: null,
      roles: ["STUDENT"],
    };
    this.users.push(user);
    return user;
  }

  async touchLastLogin(): Promise<void> {}

  async createRefreshSession(input: Omit<StoredSession, "id" | "revokedAt" | "replacedBySessionId" | "reuseDetectedAt">): Promise<StoredSession> {
    const session: StoredSession = {
      ...input,
      id: `session-${this.nextSessionId++}`,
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

  async rotateRefreshSession(input: {
    currentSessionId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    rotatedAt: Date;
  }): Promise<StoredSession | null> {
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

    const next = await this.createRefreshSession({
      userId: current.userId,
      familyId: current.familyId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
    });
    current.revokedAt = input.rotatedAt;
    current.replacedBySessionId = next.id;
    return next;
  }

  async markRefreshFamilyCompromised(
    familyId: string,
    _reusedSessionId: string,
    detectedAt: Date,
  ): Promise<void> {
    this.compromisedFamilies.push(familyId);
    for (const session of this.sessions.filter(
      (item) => item.familyId === familyId,
    )) {
      session.revokedAt ??= detectedAt;
      session.reuseDetectedAt = detectedAt;
    }
  }

  async revokeRefreshSession(sessionId: string, revokedAt: Date): Promise<void> {
    const session = this.sessions.find((item) => item.id === sessionId);
    if (session !== undefined) session.revokedAt ??= revokedAt;
  }

  async revokeAllRefreshSessions(userId: string, revokedAt: Date): Promise<void> {
    for (const session of this.sessions.filter(
      (item) => item.userId === userId,
    )) {
      session.revokedAt ??= revokedAt;
    }
  }
}

function createServices() {
  const repository = new MemoryAuthRepository();
  const passwords = new PasswordService();
  const tokens = new TokenService(
    new JwtService(),
    new ConfigService({ JWT_ACCESS_SECRET: ACCESS_SECRET }),
  );
  return {
    repository,
    passwords,
    tokens,
    service: new AuthService(repository as never, passwords, tokens),
  };
}

async function activeStudent(
  repository: MemoryAuthRepository,
  passwords: PasswordService,
  email = "student@campus.edu.vn",
) {
  const user = await repository.createPendingStudent({
    email,
    displayName: "Campus Student",
    passwordHash: await passwords.hash("StrongPass123!"),
  });
  user.status = "ACTIVE";
  user.emailVerifiedAt = new Date();
  return user;
}

describe("AuthService", () => {
  it("normalizes email and creates a pending student without issuing a session", async () => {
    const { repository, passwords, service } = createServices();

    const result = await service.register({
      email: "  Student@Campus.EDU.VN ",
      password: "StrongPass123!",
      displayName: "Campus Student",
    });

    expect(result).toMatchObject({
      user: {
        email: "student@campus.edu.vn",
        status: "PENDING",
        roles: ["STUDENT"],
      },
    });
    expect(result).not.toHaveProperty("tokens");
    expect(repository.sessions).toHaveLength(0);
    expect(repository.users[0]?.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(
      passwords.verify(repository.users[0]!.passwordHash!, "StrongPass123!"),
    ).resolves.toBe(true);
  });

  it("uses one public error shape for an unknown email and a wrong password", async () => {
    const { repository, passwords, service } = createServices();
    await activeStudent(repository, passwords);

    const attempts = [
      service.login(
        { email: "missing@campus.edu.vn", password: "StrongPass123!" },
        {},
      ),
      service.login(
        { email: "student@campus.edu.vn", password: "WrongPass123!" },
        {},
      ),
    ];

    const errors = await Promise.all(
      attempts.map((attempt) => attempt.catch((error: unknown) => error)),
    );
    for (const error of errors) {
      expect(error).toBeInstanceOf(AppError);
      expect(error).toMatchObject({
        code: "AUTH_INVALID_CREDENTIALS",
        status: 401,
        message: "Email or password is incorrect",
      });
    }
  });

  it("rejects a correct password while the account is pending or unverified", async () => {
    const { repository, passwords, service } = createServices();
    const user = await repository.createPendingStudent({
      email: "pending@campus.edu.vn",
      displayName: "Pending Student",
      passwordHash: await passwords.hash("StrongPass123!"),
    });

    await expect(
      service.login(
        { email: user.email, password: "StrongPass123!" },
        {},
      ),
    ).rejects.toMatchObject({ code: "AUTH_ACCOUNT_INACTIVE", status: 403 });
  });

  it("issues a 15-minute access token and a 30-day refresh session", async () => {
    const { repository, passwords, tokens, service } = createServices();
    const user = await activeStudent(repository, passwords);
    const before = Date.now();

    const result = await service.login(
      { email: user.email, password: "StrongPass123!" },
      { userAgent: "vitest", ipAddress: "127.0.0.1" },
    );

    const principal = await tokens.verifyAccessToken(result.tokens.accessToken);
    expect(principal).toMatchObject({
      sub: user.id,
      sid: repository.sessions[0]?.id,
      roles: ["STUDENT"],
    });
    expect(principal.exp - principal.iat).toBe(15 * 60);
    expect(result.tokens.accessExpiresInSeconds).toBe(15 * 60);
    expect(result.tokens.refreshToken).not.toContain(".");
    expect(repository.sessions[0]?.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 30 * 24 * 60 * 60 * 1000,
    );
    expect(repository.sessions[0]?.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );
  });

  it("rotates a refresh token and rejects replay by revoking its whole family", async () => {
    const { repository, passwords, service } = createServices();
    const user = await activeStudent(repository, passwords);
    const login = await service.login(
      { email: user.email, password: "StrongPass123!" },
      {},
    );

    const refreshed = await service.refresh(login.tokens.refreshToken, {
      userAgent: "rotated-client",
    });

    expect(refreshed.tokens.refreshToken).not.toBe(login.tokens.refreshToken);
    expect(repository.sessions).toHaveLength(2);
    expect(repository.sessions[0]).toMatchObject({
      revokedAt: expect.any(Date),
      replacedBySessionId: repository.sessions[1]?.id,
    });

    await expect(
      service.refresh(login.tokens.refreshToken, {}),
    ).rejects.toMatchObject({ code: "AUTH_SESSION_REVOKED", status: 401 });
    expect(repository.compromisedFamilies).toEqual([
      repository.sessions[0]?.familyId,
    ]);
    expect(repository.sessions[1]?.revokedAt).toBeInstanceOf(Date);
  });

  it("revokes one session on logout and every user session on logout-all", async () => {
    const { repository, passwords, service } = createServices();
    const user = await activeStudent(repository, passwords);
    const first = await service.login(
      { email: user.email, password: "StrongPass123!" },
      {},
    );
    const second = await service.login(
      { email: user.email, password: "StrongPass123!" },
      {},
    );

    await service.logout(repository.sessions[0]!.id);
    expect(repository.sessions[0]?.revokedAt).toBeInstanceOf(Date);
    expect(repository.sessions[1]?.revokedAt).toBeNull();

    await service.logoutAll(user.id);
    expect(repository.sessions.every((session) => session.revokedAt !== null)).toBe(
      true,
    );
    expect(first.tokens.refreshToken).not.toBe(second.tokens.refreshToken);
  });
});
