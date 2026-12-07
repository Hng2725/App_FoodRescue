import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type {
  AccessTokenPrincipal,
  AccessTokenSubject,
} from "./contracts/auth-session";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class TokenService {
  private readonly secret: string;

  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>("JWT_ACCESS_SECRET");
  }

  issueAccessToken(subject: AccessTokenSubject): Promise<string> {
    return this.jwt.signAsync(subject, {
      algorithm: "HS256",
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      secret: this.secret,
    });
  }

  verifyAccessToken(token: string): Promise<AccessTokenPrincipal> {
    return this.jwt.verifyAsync<AccessTokenPrincipal>(token, {
      algorithms: ["HS256"],
      secret: this.secret,
    });
  }

  generateRefreshToken(): string {
    return randomBytes(48).toString("base64url");
  }

  hashOpaqueToken(token: string): string {
    return createHash("sha256").update(token, "utf8").digest("hex");
  }
}
