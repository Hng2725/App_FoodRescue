import { IsEnum, IsString, IsUUID, MinLength } from "class-validator";
import { MerchantMembershipRole } from "../../generated/prisma/enums";

export class ChangeStaffRoleDto {
  @IsEnum(MerchantMembershipRole)
  role!: MerchantMembershipRole;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(32)
  token!: string;
}

export class TransferOwnershipDto {
  @IsUUID()
  targetMembershipId!: string;
}
