import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";

export class CreateMerchantDto {
  @IsString() @MinLength(2) @MaxLength(200) legalName!: string;
  @IsString() @MinLength(2) @MaxLength(150) displayName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(320)
  contactEmail!: string;

  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(50) taxCode?: string;
  @IsOptional() @IsUUID() logoFileId?: string;
}
