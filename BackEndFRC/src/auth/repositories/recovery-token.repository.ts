import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../database/prisma.service";

@Injectable()
export class RecoveryTokenRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async createEmailVerificationToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.deleteMany({
        where: { userId: input.userId, usedAt: null },
      }),
      this.prisma.emailVerificationToken.create({ data: input }),
    ]);
  }

  async verifyEmail(tokenHash: string, now: Date): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const token = await transaction.emailVerificationToken.findUnique({
        where: { tokenHash },
      });
      this.assertUsableToken(token, now);
      const consumed = await transaction.emailVerificationToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) throw this.usedTokenError();
      await transaction.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: now, status: "ACTIVE" },
      });
    });
  }

  async createPasswordResetToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({
        where: { userId: input.userId, usedAt: null },
      }),
      this.prisma.passwordResetToken.create({ data: input }),
    ]);
  }

  async resetPassword(input: {
    tokenHash: string;
    passwordHash: string;
    now: Date;
  }): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const token = await transaction.passwordResetToken.findUnique({
        where: { tokenHash: input.tokenHash },
      });
      this.assertUsableToken(token, input.now);
      const consumed = await transaction.passwordResetToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: input.now },
        },
        data: { usedAt: input.now },
      });
      if (consumed.count !== 1) throw this.usedTokenError();
      await transaction.user.update({
        where: { id: token.userId },
        data: { passwordHash: input.passwordHash },
      });
      await transaction.refreshSession.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: input.now },
      });
    });
  }

  private assertUsableToken(
    token: { id: string; userId: string; usedAt: Date | null; expiresAt: Date } | null,
    now: Date,
  ): asserts token is {
    id: string;
    userId: string;
    usedAt: Date | null;
    expiresAt: Date;
  } {
    if (token === null) {
      throw new AppError(
        "AUTH_TOKEN_INVALID",
        HttpStatus.BAD_REQUEST,
        "The token is invalid",
      );
    }
    if (token.usedAt !== null) throw this.usedTokenError();
    if (token.expiresAt <= now) {
      throw new AppError(
        "AUTH_TOKEN_EXPIRED",
        HttpStatus.BAD_REQUEST,
        "The token has expired",
      );
    }
  }

  private usedTokenError(): AppError {
    return new AppError(
      "AUTH_TOKEN_ALREADY_USED",
      HttpStatus.BAD_REQUEST,
      "The token has already been used",
    );
  }
}
