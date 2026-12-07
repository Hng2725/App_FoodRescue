import { Type } from "class-transformer";
import { IsEnum, IsInt, IsString, MaxLength, Min, MinLength } from "class-validator";
import { FileCategory } from "../../generated/prisma/enums";

export class CreateUploadIntentDto {
  @IsEnum(FileCategory)
  category!: FileCategory;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  originalName!: string;

  @IsString()
  @MaxLength(100)
  mimeType!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  checksum!: string;
}
