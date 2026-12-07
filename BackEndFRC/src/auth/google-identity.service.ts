import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppError } from "../common/errors/app-error";

export const GOOGLE_TOKEN_VERIFIER = Symbol("GOOGLE_TOKEN_VERIFIER");

interface GoogleTokenPayload {
  sub?: string;
  aud?: string | string[];
  iss?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export interface GoogleTokenVerifier {
  verifyIdToken(input: {
    idToken: string;
    audience: string[];
  }): Promise<{ getPayload(): GoogleTokenPayload | undefined }>;
}

export interface VerifiedGoogleIdentity {
  providerAccountId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

@Injectable()
export class GoogleIdentityService {
  private readonly allowedAudiences: string[];

  constructor(
    @Inject(ConfigService) config: ConfigService,
    @Inject(GOOGLE_TOKEN_VERIFIER)
    private readonly verifier: GoogleTokenVerifier,
  ) {
    this.allowedAudiences = config.get<string[]>("GOOGLE_CLIENT_IDS") ?? [];
  }

  async verify(idToken: string): Promise<VerifiedGoogleIdentity> {
    let payload: GoogleTokenPayload | undefined;
    try {
      const ticket = await this.verifier.verifyIdToken({
        idToken,
        audience: this.allowedAudiences,
      });
      payload = ticket.getPayload();
    } catch {
      throw this.invalidToken();
    }

    if (
      payload === undefined ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      !this.hasAllowedAudience(payload.aud) ||
      !["accounts.google.com", "https://accounts.google.com"].includes(
        payload.iss ?? "",
      )
    ) {
      throw this.invalidToken();
    }
    if (payload.email_verified !== true) {
      throw new AppError(
        "AUTH_GOOGLE_EMAIL_UNVERIFIED",
        HttpStatus.FORBIDDEN,
        "Google email must be verified",
      );
    }

    const email = payload.email.trim().toLowerCase();
    return {
      providerAccountId: payload.sub,
      email,
      displayName: payload.name?.trim() || email.split("@")[0] || "Student",
      avatarUrl: payload.picture ?? null,
    };
  }

  private hasAllowedAudience(audience: string | string[] | undefined): boolean {
    if (this.allowedAudiences.length === 0) return false;
    const values = Array.isArray(audience) ? audience : [audience];
    return values.some(
      (value) => value !== undefined && this.allowedAudiences.includes(value),
    );
  }

  private invalidToken(): AppError {
    return new AppError(
      "AUTH_GOOGLE_INVALID_TOKEN",
      HttpStatus.UNAUTHORIZED,
      "Google identity token is invalid",
    );
  }
}
