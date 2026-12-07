import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AppError } from "../../common/errors/app-error";
import { REQUIRED_ROLES } from "../decorators/require-roles.decorator";
import type { RequestWithPrincipal } from "../contracts/authenticated-principal";
import type { GlobalRole } from "../../generated/prisma/enums";

@Injectable()
export class GlobalRoleGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<GlobalRole[]>(
      REQUIRED_ROLES,
      [context.getHandler(), context.getClass()],
    );
    if (required === undefined || required.length === 0) return true;
    const principal = context
      .switchToHttp()
      .getRequest<RequestWithPrincipal>().principal;
    if (
      principal === undefined ||
      !required.some((role) => principal.roles.includes(role))
    ) {
      throw new AppError("FORBIDDEN", 403, "This action is not allowed");
    }
    return true;
  }
}
