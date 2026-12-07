import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { AccessTokenPrincipal } from "./contracts/auth-session";
import { AuthRepository } from "./repositories/auth.repository";
import { TokenService } from "./token.service";

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  auth?: AccessTokenPrincipal;
}

@Injectable()
export class AuthAccessGuard implements CanActivate {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(AuthRepository) private readonly repository: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const header = Array.isArray(authorization)
      ? authorization[0]
      : authorization;
    const match = /^Bearer\s+(.+)$/i.exec(header ?? "");
    if (match === null) throw this.unauthorized();

    let principal: AccessTokenPrincipal;
    try {
      principal = await this.tokens.verifyAccessToken(match[1]!);
    } catch {
      throw this.unauthorized();
    }

    const session = await this.repository.findRefreshSessionById(principal.sid);
    const now = new Date();
    if (
      session === null ||
      session.userId !== principal.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      session.user.status !== "ACTIVE" ||
      session.user.emailVerifiedAt === null
    ) {
      throw this.unauthorized();
    }

    request.auth = { ...principal, roles: session.user.roles };
    return true;
  }

  private unauthorized(): AppError {
    return new AppError(
      "AUTH_SESSION_REVOKED",
      HttpStatus.UNAUTHORIZED,
      "The session is invalid or has been revoked",
    );
  }
}
