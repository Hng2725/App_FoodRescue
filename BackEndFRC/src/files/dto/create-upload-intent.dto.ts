import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsInt, IsString, Matches, MaxLength, Min, MinLength } from "class-validator";
import { FileCategory } from "../../generated/prisma/enums";

export const SHA256_CHECKSUM_PATTERN = /^sha256:[a-f0-9]{64}$/;

export class CreateUploadIntentDto {
  @IsEnum(FileCategory)
  @ApiProperty({ enum: FileCategory, enumName: "FileCategory" })
  category!: FileCategory;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @ApiProperty({ type: String, minLength: 1, maxLength: 255 })
  originalName!: string;

  @IsString()
  @MaxLength(100)
  @ApiProperty({ type: String, maxLength: 100 })
  mimeType!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @ApiProperty({ type: Number, minimum: 1 })
  sizeBytes!: number;

  @IsString()
  @Matches(SHA256_CHECKSUM_PATTERN, { message: "checksum must be formatted as sha256:<64 lowercase hex characters>" })
  @ApiProperty({ type: String, pattern: "^sha256:[a-f0-9]{64}$", minLength: 71, maxLength: 71 })
  checksum!: string;
}
