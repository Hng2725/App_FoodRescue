import { Transform } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsString, IsUUID, MaxLength, MinLength, ValidateIf } from "class-validator";

export class UpdateMyProfileDto {
  @ApiPropertyOptional({ type: String, minLength: 2, maxLength: 120 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional({ type: String, maxLength: 30 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  avatarFileId?: string;
}
