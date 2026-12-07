import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { OAuth2Client } from "google-auth-library";
import {
  LocalTransactionalEmailAdapter,
  TRANSACTIONAL_EMAIL_PORT,
} from "../notifications/ports/transactional-email.port";
import { ResendEmailAdapter } from "../notifications/adapters/resend-email.adapter";
import { AccountRecoveryService } from "./account-recovery.service";
import { AuthAccessGuard } from "./auth-access.guard";
import { AuthController, type HttpAuthRequest } from "./auth.controller";
import { AuthService } from "./auth.service";
import { PasswordService } from "./password.service";
import { AuthRepository } from "./repositories/auth.repository";
import { RecoveryTokenRepository } from "./repositories/recovery-token.repository";
import { TokenService } from "./token.service";
import { readRefreshCookie, WebAuthController } from "./web-auth.controller";
import { LocalAuthEmailAdapter } from "./local-auth-email.adapter";
import {
  GOOGLE_TOKEN_VERIFIER,
  GoogleIdentityService,
} from "./google-identity.service";

@Module({
  imports: [
    JwtModule.register({}),
    ThrottlerModule.forRoot([{
      name: "default",
      limit: 100,
      ttl: 60_000,
      skipIf: (context) => context.getClass() === WebAuthController
        && context.getHandler() === WebAuthController.prototype.refresh
        && readRefreshCookie(context.switchToHttp().getRequest<HttpAuthRequest>()) === undefined,
    }]),
  ],
  controllers: [AuthController, WebAuthController],
  providers: [
    AuthRepository,
    RecoveryTokenRepository,
    AuthService,
    AccountRecoveryService,
    AuthAccessGuard,
    PasswordService,
    TokenService,
    GoogleIdentityService,
    {
      provide: GOOGLE_TOKEN_VERIFIER,
      useFactory: () => {
        const client = new OAuth2Client();
        return {
          verifyIdToken: (input: { idToken: string; audience: string[] }) =>
            client.verifyIdToken(input),
        };
      },
    },
    {
      provide: TRANSACTIONAL_EMAIL_PORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>("EMAIL_PROVIDER") === "resend"
          ? new ResendEmailAdapter(
              config.getOrThrow<string>("RESEND_API_KEY"),
              config.getOrThrow<string>("EMAIL_FROM"),
              config.getOrThrow<string>("APP_PUBLIC_URL"),
            )
          : config.get<string>("NODE_ENV") === "development" && config.get<boolean>("LOCAL_EMAIL_LINKS")
            ? new LocalAuthEmailAdapter(config.getOrThrow<string>("APP_PUBLIC_URL"))
            : new LocalTransactionalEmailAdapter(),
    },
  ],
  exports: [
    AuthRepository,
    AuthAccessGuard,
    AuthService,
    PasswordService,
    TokenService,
    TRANSACTIONAL_EMAIL_PORT,
  ],
})
export class AuthModule {}
