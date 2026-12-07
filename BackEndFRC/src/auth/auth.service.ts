import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type {
  AuthTokens,
  AuthUserRecord,
  PublicAuthUser,
  SessionContext,
} from "./contracts/auth-session";
import type { VerifiedGoogleIdentity } from "./google-identity.service";
import { PasswordService } from "./password.service";
import {
  AuthRepository,
  DuplicateEmailError,
} from "./repositories/auth.repository";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_MS,
  TokenService,
} from "./token.service";

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function publicUser(user: AuthUserRecord): PublicAuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    roles: user.roles,
  };
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(AuthRepository) private readonly repository: AuthRepository,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(TokenService) private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<{ user: PublicAuthUser }> {
    const email = normalizeEmail(input.email);
    if ((await this.repository.findUserByEmail(email)) !== null) {
      throw new AppError(
        "EMAIL_ALREADY_EXISTS",
        HttpStatus.CONFLICT,
        "An account with this email already exists",
      );
    }

    try {
      const user = await this.repository.createPendingBuyer({
        email,
        passwordHash: await this.passwords.hash(input.password),
        displayName: input.displayName.trim(),
      });
      return { user: publicUser(user) };
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        throw new AppError(
          "EMAIL_ALREADY_EXISTS",
          HttpStatus.CONFLICT,
          "An account with this email already exists",
        );
      }
      throw error;
    }
  }

  async login(
    input: LoginInput,
    context: SessionContext,
  ): Promise<{ user: PublicAuthUser; tokens: AuthTokens }> {
    const user = await this.repository.findUserByEmail(
      normalizeEmail(input.email),
    );
    const passwordValid = await this.passwords.verifyOrDummy(
      user?.passwordHash,
      input.password,
    );
    if (user === null || !passwordValid) {
      throw new AppError(
        "AUTH_INVALID_CREDENTIALS",
        HttpStatus.UNAUTHORIZED,
        "Email or password is incorrect",
      );
    }
    this.assertActiveVerifiedUser(user);

    const now = new Date();
    const tokens = await this.createSession(user, context, now, user.passwordHash);
    await this.repository.touchLastLogin(user.id, now);
    return { user: publicUser(user), tokens };
  }

  async googleLogin(
    identity: VerifiedGoogleIdentity,
    context: SessionContext,
  ): Promise<{ user: PublicAuthUser; tokens: AuthTokens }> {
    const user = await this.repository.findOrCreateGoogleUser(identity);
    this.assertActiveVerifiedUser(user);
    const now = new Date();
    const tokens = await this.createSession(user, context, now);
    await this.repository.touchLastLogin(user.id, now);
    return { user: publicUser(user), tokens };
  }

  async refresh(
    rawToken: string,
    context: SessionContext,
  ): Promise<{ user: PublicAuthUser; tokens: AuthTokens }> {
    const current = await this.repository.findRefreshSessionByTokenHash(
      this.tokens.hashOpaqueToken(rawToken),
    );
    if (current === null) {
      throw this.sessionRevokedError();
    }

    const now = new Date();
    if (current.revokedAt !== null || current.replacedBySessionId !== null) {
      if (current.replacedBySessionId !== null) {
        await this.repository.markRefreshFamilyCompromised(
          current.familyId,
          current.userId,
          now,
        );
      }
      throw this.sessionRevokedError();
    }
    if (current.expiresAt <= now) {
      await this.repository.revokeRefreshSession(current.id, now);
      throw this.sessionRevokedError();
    }
    this.assertActiveVerifiedUser(current.user);

    const nextRawToken = this.tokens.generateRefreshToken();
    const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
    const replacement = await this.repository.rotateRefreshSession({
      currentSessionId: current.id,
      tokenHash: this.tokens.hashOpaqueToken(nextRawToken),
      expiresAt: nextExpiresAt,
      userAgent: context.userAgent ?? null,
      ipAddress: context.ipAddress ?? null,
      rotatedAt: now,
    });
    if (replacement === null) {
      await this.repository.markRefreshFamilyCompromised(
        current.familyId,
        current.userId,
        now,
      );
      throw this.sessionRevokedError();
    }

    return {
      user: publicUser(current.user),
      tokens: await this.issueTokens(
        current.user,
        replacement.id,
        nextRawToken,
        nextExpiresAt,
      ),
    };
  }

  async logout(sessionId: string): Promise<{ loggedOut: true }> {
    await this.repository.revokeRefreshSession(sessionId, new Date());
    return { loggedOut: true };
  }

  async logoutByRefreshToken(token: string): Promise<void> {
    const session = await this.repository.findRefreshSessionByTokenHash(
      this.tokens.hashOpaqueToken(token),
    );
    if (session !== null && session.expiresAt > new Date()) {
      await this.repository.revokeRefreshFamily(session.familyId, session.userId, new Date());
    }
  }

  async logoutAll(userId: string): Promise<{ loggedOut: true }> {
    await this.repository.revokeAllRefreshSessions(userId, new Date());
    return { loggedOut: true };
  }

  async me(userId: string): Promise<{ user: PublicAuthUser }> {
    const user = await this.repository.findUserById(userId);
    if (user === null || user.status !== "ACTIVE") {
      throw this.sessionRevokedError();
    }
    return { user: publicUser(user) };
  }

  private async createSession(
    user: AuthUserRecord,
    context: SessionContext,
    now: Date,
    expectedPasswordHash?: string | null,
  ): Promise<AuthTokens> {
    const refreshToken = this.tokens.generateRefreshToken();
    const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
    const session = await this.repository.createRefreshSession({
      userId: user.id,
      familyId: randomUUID(),
      tokenHash: this.tokens.hashOpaqueToken(refreshToken),
      expiresAt: refreshExpiresAt,
      userAgent: context.userAgent ?? null,
      ipAddress: context.ipAddress ?? null,
      expectedPasswordHash,
    });
    return this.issueTokens(
      user,
      session.id,
      refreshToken,
      refreshExpiresAt,
    );
  }

  private async issueTokens(
    user: AuthUserRecord,
    sessionId: string,
    refreshToken: string,
    refreshExpiresAt: Date,
  ): Promise<AuthTokens> {
    return {
      accessToken: await this.tokens.issueAccessToken({
        sub: user.id,
        sid: sessionId,
        roles: user.roles,
      }),
      refreshToken,
      tokenType: "Bearer",
      accessExpiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresAt,
    };
  }

  private assertActiveVerifiedUser(user: AuthUserRecord): void {
    if (user.status !== "ACTIVE" || user.emailVerifiedAt === null) {
      throw new AppError(
        "AUTH_ACCOUNT_INACTIVE",
        HttpStatus.FORBIDDEN,
        "The account must be active and email-verified",
      );
    }
  }

  private sessionRevokedError(): AppError {
    return new AppError(
      "AUTH_SESSION_REVOKED",
      HttpStatus.UNAUTHORIZED,
      "The session is invalid or has been revoked",
    );
  }
}
