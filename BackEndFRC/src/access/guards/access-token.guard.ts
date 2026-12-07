import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { AuthRepository } from "../../auth/repositories/auth.repository";
import { TokenService } from "../../auth/token.service";
import type { RequestWithPrincipal } from "../contracts/authenticated-principal";

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(AuthRepository) private readonly repository: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithPrincipal>();
    const authorization = request.headers.authorization;
    const header = Array.isArray(authorization)
      ? authorization[0]
      : authorization;
    const match = /^Bearer\s+(.+)$/i.exec(header ?? "");
    if (match === null) throw this.unauthorized();

    let claims;
    try {
      claims = await this.tokens.verifyAccessToken(match[1]!);
    } catch {
      throw this.unauthorized();
    }
    const session = await this.repository.findRefreshSessionById(claims.sid);
    if (
      session === null ||
      session.userId !== claims.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.user.status !== "ACTIVE" ||
      session.user.emailVerifiedAt === null
    ) {
      throw this.unauthorized();
    }
    request.principal = {
      userId: claims.sub,
      sessionId: claims.sid,
      roles: session.user.roles,
    };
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
