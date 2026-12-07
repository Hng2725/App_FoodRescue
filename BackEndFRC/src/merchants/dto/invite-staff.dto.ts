import { Transform } from "class-transformer";
import { IsEmail, IsEnum, MaxLength } from "class-validator";
import { MerchantMembershipRole } from "../../generated/prisma/enums";

export class InviteStaffDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsEnum(MerchantMembershipRole)
  role!: MerchantMembershipRole;
}
