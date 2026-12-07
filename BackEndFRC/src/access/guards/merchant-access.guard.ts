import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AppError } from "../../common/errors/app-error";
import { AccessPolicyService } from "../access-policy.service";
import type { RequestWithPrincipal } from "../contracts/authenticated-principal";
import {
  MEMBERSHIP_REQUIREMENT,
  type MembershipRequirement,
} from "../decorators/require-membership.decorator";

@Injectable()
export class MerchantAccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AccessPolicyService) private readonly policy: AccessPolicyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement =
      this.reflector.getAllAndOverride<MembershipRequirement>(
        MEMBERSHIP_REQUIREMENT,
        [context.getHandler(), context.getClass()],
      );
    if (requirement === undefined) return true;
    const request = context.switchToHttp().getRequest<RequestWithPrincipal>();
    if (request.principal === undefined) {
      throw new AppError("UNAUTHORIZED", 401, "Authentication is required");
    }
    const resourceId = request.params[requirement.parameter];
    if (resourceId === undefined || resourceId.length === 0) {
      throw new AppError("VALIDATION_ERROR", 400, "Resource identifier is required");
    }
    if (requirement.resource === "merchant") {
      await this.policy.requireMerchantAccess(
        request.principal.userId,
        resourceId,
        requirement.minimumRole,
      );
    } else {
      await this.policy.requireStoreAccess(
        request.principal.userId,
        resourceId,
        requirement.minimumRole,
      );
    }
    return true;
  }
}
