import { SetMetadata } from "@nestjs/common";
import type { GlobalRole } from "../../generated/prisma/enums";

export const REQUIRED_ROLES = "required-global-roles";
export const RequireRoles = (...roles: GlobalRole[]) =>
  SetMetadata(REQUIRED_ROLES, roles);
