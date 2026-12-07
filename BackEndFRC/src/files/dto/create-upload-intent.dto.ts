import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsInt, IsString, MaxLength, Min, MinLength } from "class-validator";
import { FileCategory } from "../../generated/prisma/enums";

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
  @MinLength(8)
  @MaxLength(128)
  @ApiProperty({ type: String, minLength: 8, maxLength: 128 })
  checksum!: string;
}
