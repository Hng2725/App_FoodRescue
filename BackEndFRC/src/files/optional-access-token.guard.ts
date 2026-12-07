import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import type { RequestWithPrincipal } from "../access/contracts/authenticated-principal";

@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
  constructor(
    @Inject(AccessTokenGuard) private readonly accessToken: AccessTokenGuard,
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const authorization = context
      .switchToHttp()
      .getRequest<RequestWithPrincipal>().headers.authorization;
    if (authorization === undefined) return true;
    return this.accessToken.canActivate(context);
  }
}
