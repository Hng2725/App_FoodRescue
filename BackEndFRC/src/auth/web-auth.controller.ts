import {
  Body, Controller, Header, HttpCode, HttpStatus, Inject, Post, Req, Res, UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBody, ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { AppError } from "../common/errors/app-error";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { requestContext, type HttpAuthRequest } from "./auth.controller";
import { AuthService } from "./auth.service";
import { LoggedOutDto, WebSessionDto } from "./dto/auth-responses.dto";
import { LoginDto } from "./dto/login.dto";

const COOKIE_NAME = "frc_refresh";
const COOKIE_PATH = "/api/v1/auth/web";
const REFRESH_TOKEN = /^[A-Za-z0-9_-]{64}$/;

export function readRefreshCookie(request: HttpAuthRequest): string | undefined {
  const cookies = request.headers.cookie;
  if (typeof cookies !== "string") return undefined;
  const matches = cookies.split(";").map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(COOKIE_NAME + "="));
  const token = matches.length === 1 ? matches[0]!.slice(COOKIE_NAME.length + 1) : "";
  return REFRESH_TOKEN.test(token) ? token : undefined;
}

interface WebCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  expires?: Date;
}

interface WebAuthResponse {
  cookie(name: string, value: string, options: WebCookieOptions): void;
  clearCookie(name: string, options: WebCookieOptions): void;
}

@ApiTags("auth")
@Controller("auth/web")
@UseGuards(ThrottlerGuard)
export class WebAuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @ApiBody({ type: LoginDto })
  @ApiEnvelopeResponse(200, WebSessionDto)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(@Body() input: LoginDto, @Req() request: HttpAuthRequest, @Res({ passthrough: true }) response: WebAuthResponse) {
    this.checkOrigin(request);
    const session = await this.auth.login(input, requestContext(request));
    const previousToken = readRefreshCookie(request);
    if (previousToken !== undefined) await this.auth.logoutByRefreshToken(previousToken);
    return this.setSession(response, session);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @ApiCookieAuth(COOKIE_NAME)
  @ApiEnvelopeResponse(200, WebSessionDto)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async refresh(@Req() request: HttpAuthRequest, @Res({ passthrough: true }) response: WebAuthResponse) {
    this.checkOrigin(request);
    const token = readRefreshCookie(request);
    if (token === undefined) {
      throw new AppError("AUTH_SESSION_REVOKED", HttpStatus.UNAUTHORIZED, "The session is invalid or has been revoked");
    }
    try {
      return this.setSession(response, await this.auth.refresh(token, requestContext(request)));
    } catch (error) {
      if (error instanceof AppError && (error.status === 401 || error.status === 403)) {
        response.clearCookie(COOKIE_NAME, this.cookieOptions());
      }
      throw error;
    }
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @ApiCookieAuth(COOKIE_NAME)
  @ApiEnvelopeResponse(200, LoggedOutDto)
  async logout(@Req() request: HttpAuthRequest, @Res({ passthrough: true }) response: WebAuthResponse) {
    this.checkOrigin(request);
    const token = readRefreshCookie(request);
    if (token !== undefined) await this.auth.logoutByRefreshToken(token);
    response.clearCookie(COOKIE_NAME, this.cookieOptions());
    return { loggedOut: true as const };
  }

  private checkOrigin(request: HttpAuthRequest): void {
    const origin = request.headers.origin;
    const publicUrl = this.config.getOrThrow<string>("APP_PUBLIC_URL");
    const allowedOrigins = this.config.get<string[]>("CORS_ORIGINS") ?? [];
    if (typeof origin !== "string" || (origin !== new URL(publicUrl).origin && !allowedOrigins.includes(origin))) {
      throw new AppError("AUTH_ORIGIN_NOT_ALLOWED", HttpStatus.FORBIDDEN, "The request origin is not allowed");
    }
  }

  private cookieOptions(): WebCookieOptions {
    return {
      httpOnly: true,
      sameSite: "lax",
      path: COOKIE_PATH,
      secure: this.config.get<string>("NODE_ENV") === "production",
    };
  }

  private setSession(response: WebAuthResponse, session: Awaited<ReturnType<AuthService["login"]>>): WebSessionDto {
    const { user, tokens } = session;
    response.cookie(COOKIE_NAME, tokens.refreshToken, {
      ...this.cookieOptions(),
      expires: tokens.refreshExpiresAt,
    });
    return { user, accessToken: tokens.accessToken, accessExpiresInSeconds: tokens.accessExpiresInSeconds };
  }
}
