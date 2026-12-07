import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { FileCategory, FileVisibility } from "../../generated/prisma/enums";

export class SignedDownloadDto {
  @ApiProperty({ type: String, format: "uri" }) url!: string;
  @ApiProperty({ type: String, format: "date-time" }) expiresAt!: Date;
}

export class UploadIntentDto extends SignedDownloadDto {
  @ApiProperty({ type: String }) bucket!: string;
  @ApiProperty({ type: String }) objectKey!: string;
  @ApiPropertyOptional({ type: String }) token?: string;
}

export class UploadedFileDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) storageProvider!: string;
  @ApiProperty({ type: String }) bucket!: string;
  @ApiProperty({ type: String }) objectKey!: string;
  @ApiProperty({ type: String }) originalName!: string;
  @ApiProperty({ type: String }) mimeType!: string;
  @ApiProperty({ type: Number }) sizeBytes!: number;
  @ApiProperty({ type: String, nullable: true }) checksum!: string | null;
  @ApiProperty({ enum: FileVisibility, enumName: "FileVisibility" }) visibility!: FileVisibility;
  @ApiProperty({ enum: FileCategory, enumName: "FileCategory" }) category!: FileCategory;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
}
