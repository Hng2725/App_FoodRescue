import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import {
  AuthUserResponseDto,
  LoggedOutDto,
  MobileSessionDto,
  PasswordResetAcceptedDto,
  PasswordResetDto,
  VerifiedEmailDto,
} from "./dto/auth-responses.dto";
import { AccountRecoveryService } from "./account-recovery.service";
import { AuthAccessGuard, type AuthenticatedRequest } from "./auth-access.guard";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { GoogleLoginDto } from "./dto/google-login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { GoogleIdentityService } from "./google-identity.service";

export interface HttpAuthRequest extends AuthenticatedRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
}

export function requestContext(request: HttpAuthRequest) {
  const userAgent = request.headers["user-agent"];
  return {
    userAgent: (Array.isArray(userAgent) ? userAgent[0] : userAgent)?.slice(
      0,
      500,
    ),
    ipAddress: request.ip ?? request.socket?.remoteAddress,
  };
}

function requirePrincipal(request: HttpAuthRequest) {
  if (request.auth === undefined) {
    throw new Error("Authenticated request has no principal");
  }
  return request.auth;
}

@ApiTags("auth")
@Controller("auth")
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AccountRecoveryService)
    private readonly recovery: AccountRecoveryService,
    @Inject(GoogleIdentityService)
    private readonly googleIdentity: GoogleIdentityService,
  ) {}

  @Post("register")
  @ApiBody({ type: RegisterDto })
  @ApiEnvelopeResponse(201, AuthUserResponseDto)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() input: RegisterDto) {
    const result = await this.auth.register(input);
    await this.recovery.sendEmailVerification(result.user);
    return result;
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: LoginDto })
  @ApiEnvelopeResponse(200, MobileSessionDto)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  login(@Body() input: LoginDto, @Req() request: HttpAuthRequest) {
    return this.auth.login(input, requestContext(request));
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: RefreshDto })
  @ApiEnvelopeResponse(200, MobileSessionDto)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  refresh(@Body() input: RefreshDto, @Req() request: HttpAuthRequest) {
    return this.auth.refresh(input.refreshToken, requestContext(request));
  }

  @Post("google")
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: GoogleLoginDto })
  @ApiEnvelopeResponse(200, MobileSessionDto)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async google(
    @Body() input: GoogleLoginDto,
    @Req() request: HttpAuthRequest,
  ) {
    const identity = await this.googleIdentity.verify(input.idToken);
    return this.auth.googleLogin(identity, requestContext(request));
  }

  @Post("email/verify")
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: VerifyEmailDto })
  @ApiEnvelopeResponse(200, VerifiedEmailDto)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyEmail(@Body() input: VerifyEmailDto) {
    return this.recovery.verifyEmail(input.token);
  }

  @Post("password/forgot")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiBody({ type: ForgotPasswordDto })
  @ApiEnvelopeResponse(202, PasswordResetAcceptedDto)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  forgotPassword(@Body() input: ForgotPasswordDto) {
    return this.recovery.forgotPassword(input.email);
  }

  @Post("password/reset")
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: ResetPasswordDto })
  @ApiEnvelopeResponse(200, PasswordResetDto)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resetPassword(@Body() input: ResetPasswordDto) {
    return this.recovery.resetPassword(input.token, input.newPassword);
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(AuthAccessGuard)
  @ApiEnvelopeResponse(200, LoggedOutDto)
  logout(@Req() request: HttpAuthRequest) {
    return this.auth.logout(requirePrincipal(request).sid);
  }

  @Post("logout-all")
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(AuthAccessGuard)
  logoutAll(@Req() request: HttpAuthRequest) {
    return this.auth.logoutAll(requirePrincipal(request).sub);
  }

  @Get("me")
  @ApiEnvelopeResponse(200, AuthUserResponseDto)
  @ApiBearerAuth()
  @UseGuards(AuthAccessGuard)
  me(@Req() request: HttpAuthRequest) {
    return this.auth.me(requirePrincipal(request).sub);
  }
}
