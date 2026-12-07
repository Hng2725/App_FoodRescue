import { SetMetadata } from "@nestjs/common";
import type { MerchantMembershipRole } from "../../generated/prisma/enums";

export const MEMBERSHIP_REQUIREMENT = "merchant-membership-requirement";

export interface MembershipRequirement {
  resource: "merchant" | "store";
  parameter: string;
  minimumRole: MerchantMembershipRole;
}

export const RequireMerchantAccess = (
  minimumRole: MerchantMembershipRole = "STAFF",
  parameter = "merchantId",
) =>
  SetMetadata(MEMBERSHIP_REQUIREMENT, {
    resource: "merchant",
    parameter,
    minimumRole,
  } satisfies MembershipRequirement);

export const RequireStoreAccess = (
  minimumRole: MerchantMembershipRole = "STAFF",
  parameter = "storeId",
) =>
  SetMetadata(MEMBERSHIP_REQUIREMENT, {
    resource: "store",
    parameter,
    minimumRole,
  } satisfies MembershipRequirement);
