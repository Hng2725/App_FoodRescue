import { Inject, Injectable } from "@nestjs/common";
import {
  TRANSACTIONAL_EMAIL_PORT,
  type TransactionalEmailPort,
} from "../notifications/ports/transactional-email.port";
import type { PublicAuthUser } from "./contracts/auth-session";
import { PasswordService } from "./password.service";
import { AuthRepository } from "./repositories/auth.repository";
import { RecoveryTokenRepository } from "./repositories/recovery-token.repository";
import { TokenService } from "./token.service";

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AccountRecoveryService {
  constructor(
    @Inject(RecoveryTokenRepository)
    private readonly recoveryTokens: RecoveryTokenRepository,
    @Inject(AuthRepository) private readonly users: AuthRepository,
    @Inject(PasswordService) private readonly passwords: PasswordService,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(TRANSACTIONAL_EMAIL_PORT)
    private readonly email: TransactionalEmailPort,
  ) {}

  async sendEmailVerification(user: PublicAuthUser): Promise<void> {
    const rawToken = this.tokens.generateRefreshToken();
    await this.recoveryTokens.createEmailVerificationToken({
      userId: user.id,
      tokenHash: this.tokens.hashOpaqueToken(rawToken),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });
    await this.email.sendVerification({
      email: user.email,
      displayName: user.displayName,
      token: rawToken,
    });
  }

  async verifyEmail(rawToken: string): Promise<{ verified: true }> {
    await this.recoveryTokens.verifyEmail(
      this.tokens.hashOpaqueToken(rawToken),
      new Date(),
    );
    return { verified: true };
  }

  async forgotPassword(email: string): Promise<{ accepted: true }> {
    const user = await this.users.findUserByEmail(email.trim().toLowerCase());
    if (user !== null && user.passwordHash !== null) {
      const rawToken = this.tokens.generateRefreshToken();
      await this.recoveryTokens.createPasswordResetToken({
        userId: user.id,
        tokenHash: this.tokens.hashOpaqueToken(rawToken),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      });
      await this.email.sendPasswordReset({
        email: user.email,
        displayName: user.displayName,
        token: rawToken,
      });
    }
    return { accepted: true };
  }

  async resetPassword(
    rawToken: string,
    newPassword: string,
  ): Promise<{ reset: true }> {
    await this.recoveryTokens.resetPassword({
      tokenHash: this.tokens.hashOpaqueToken(rawToken),
      passwordHash: await this.passwords.hash(newPassword),
      now: new Date(),
    });
    return { reset: true };
  }
}
