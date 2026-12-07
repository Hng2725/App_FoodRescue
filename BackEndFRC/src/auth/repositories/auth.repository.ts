import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import type { VerifiedGoogleIdentity } from "../google-identity.service";
import type {
  AuthUserRecord,
  RefreshSessionRecord,
  RefreshSessionWithUser,
} from "../contracts/auth-session";
import type { AccountStatus, GlobalRole } from "../../generated/prisma/enums";
import { PrismaService } from "../../database/prisma.service";
import { lockUserSessions } from "./user-session-lock";

interface UserWithRolesRow {
  id: string;
  email: string;
  passwordHash: string | null;
  displayName: string;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  roles: Array<{ role: GlobalRole }>;
}

interface RefreshSessionRow {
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

export class DuplicateEmailError extends Error {
  constructor() {
    super("Email already exists");
    this.name = "DuplicateEmailError";
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function mapUser(user: UserWithRolesRow): AuthUserRecord {
  return {
    id: user.id,
    email: user.email,
    passwordHash: user.passwordHash,
    displayName: user.displayName,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    roles: user.roles.map(({ role }) => role),
  };
}

function mapSession(session: RefreshSessionRow): RefreshSessionRecord {
  return {
    id: session.id,
    userId: session.userId,
    familyId: session.familyId,
    tokenHash: session.tokenHash,
    expiresAt: session.expiresAt,
    revokedAt: session.revokedAt,
    replacedBySessionId: session.replacedBySessionId,
    reuseDetectedAt: session.reuseDetectedAt,
    userAgent: session.userAgent,
    ipAddress: session.ipAddress,
  };
}

@Injectable()
export class AuthRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { roles: { select: { role: true } } },
    });
    return user === null ? null : mapUser(user);
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: { select: { role: true } } },
    });
    return user === null ? null : mapUser(user);
  }

  async findOrCreateGoogleUser(
    identity: VerifiedGoogleIdentity,
  ): Promise<AuthUserRecord> {
    return this.prisma.$transaction(async (transaction) => {
      const linked = await transaction.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId: identity.providerAccountId,
          },
        },
        include: { user: { include: { roles: { select: { role: true } } } } },
      });
      if (linked !== null) return mapUser(linked.user);

      const matchingUser = await transaction.user.findUnique({
        where: { email: identity.email },
        include: {
          roles: { select: { role: true } },
          oauthAccounts: {
            where: { provider: "google" },
            select: { id: true },
          },
        },
      });

      if (matchingUser !== null) {
        if (matchingUser.emailVerifiedAt === null || matchingUser.status !== "ACTIVE") {
          throw new AppError(
            "AUTH_ACCOUNT_INACTIVE",
            HttpStatus.FORBIDDEN,
            "The account must be active and email-verified",
          );
        }
        if (matchingUser.oauthAccounts.length > 0) {
          throw new AppError(
            "AUTH_GOOGLE_ACCOUNT_CONFLICT",
            HttpStatus.CONFLICT,
            "A different Google account is already linked",
          );
        }
        await transaction.oAuthAccount.create({
          data: {
            userId: matchingUser.id,
            provider: "google",
            providerAccountId: identity.providerAccountId,
          },
        });
        return mapUser(matchingUser);
      }

      const created = await transaction.user.create({
        data: {
          email: identity.email,
          passwordHash: null,
          displayName: identity.displayName,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          roles: { create: { role: "BUYER" } },
          oauthAccounts: {
            create: {
              provider: "google",
              providerAccountId: identity.providerAccountId,
            },
          },
        },
        include: { roles: { select: { role: true } } },
      });
      return mapUser(created);
    });
  }

  async createPendingBuyer(input: {
    email: string;
    passwordHash: string;
    displayName: string;
  }): Promise<AuthUserRecord> {
    try {
      const user = await this.prisma.$transaction((transaction) =>
        transaction.user.create({
          data: {
            ...input,
            status: "PENDING",
            roles: { create: { role: "BUYER" } },
          },
          include: { roles: { select: { role: true } } },
        }),
      );
      return mapUser(user);
    } catch (error) {
      if (isUniqueConstraintError(error)) throw new DuplicateEmailError();
      throw error;
    }
  }

  async touchLastLogin(userId: string, loggedInAt: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: loggedInAt },
    });
  }

  async createRefreshSession(input: {
    userId: string;
    familyId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    expectedPasswordHash?: string | null;
  }): Promise<RefreshSessionRecord> {
    const { expectedPasswordHash, ...data } = input;
    return this.prisma.$transaction(async (transaction) => {
      await lockUserSessions(transaction, data.userId);
      if (expectedPasswordHash !== undefined) {
        const user = await transaction.user.findUnique({
          where: { id: data.userId },
          select: { passwordHash: true },
        });
        if (user?.passwordHash !== expectedPasswordHash) {
          throw new AppError("AUTH_INVALID_CREDENTIALS", HttpStatus.UNAUTHORIZED, "Email or password is incorrect");
        }
      }
      return mapSession(await transaction.refreshSession.create({ data }));
    });
  }

  async findRefreshSessionByTokenHash(
    tokenHash: string,
  ): Promise<RefreshSessionWithUser | null> {
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: { user: { include: { roles: { select: { role: true } } } } },
    });
    if (session === null) return null;
    return { ...mapSession(session), user: mapUser(session.user) };
  }

  async findRefreshSessionById(
    id: string,
  ): Promise<RefreshSessionWithUser | null> {
    const session = await this.prisma.refreshSession.findUnique({
      where: { id },
      include: { user: { include: { roles: { select: { role: true } } } } },
    });
    if (session === null) return null;
    return { ...mapSession(session), user: mapUser(session.user) };
  }

  async rotateRefreshSession(input: {
    currentSessionId: string;
    tokenHash: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    rotatedAt: Date;
  }): Promise<RefreshSessionRecord | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const current = await transaction.refreshSession.findUniqueOrThrow({
          where: { id: input.currentSessionId },
          select: { userId: true, familyId: true },
        });
        await lockUserSessions(transaction, current.userId);
        const guardedUpdate = await transaction.refreshSession.updateMany({
          where: {
            id: input.currentSessionId,
            revokedAt: null,
            replacedBySessionId: null,
            expiresAt: { gt: input.rotatedAt },
          },
          data: { revokedAt: input.rotatedAt },
        });
        if (guardedUpdate.count !== 1) return null;

        const replacement = await transaction.refreshSession.create({
          data: {
            userId: current.userId,
            familyId: current.familyId,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            userAgent: input.userAgent,
            ipAddress: input.ipAddress,
          },
        });
        await transaction.refreshSession.update({
          where: { id: input.currentSessionId },
          data: { replacedBySessionId: replacement.id },
        });
        return mapSession(replacement);
      },
    );
  }

  async markRefreshFamilyCompromised(
    familyId: string,
    userId: string,
    detectedAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await lockUserSessions(transaction, userId);
      await transaction.refreshSession.updateMany({
        where: { userId, familyId },
        data: { revokedAt: detectedAt, reuseDetectedAt: detectedAt },
      });
    });
  }

  async revokeRefreshSession(sessionId: string, revokedAt: Date): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt },
    });
  }

  async revokeRefreshFamily(familyId: string, userId: string, revokedAt: Date): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await lockUserSessions(transaction, userId);
      await transaction.refreshSession.updateMany({
        where: { userId, familyId, revokedAt: null },
        data: { revokedAt },
      });
    });
  }

  async revokeAllRefreshSessions(
    userId: string,
    revokedAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await lockUserSessions(transaction, userId);
      await transaction.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt },
      });
    });
  }
}
