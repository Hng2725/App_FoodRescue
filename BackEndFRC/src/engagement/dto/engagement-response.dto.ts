import { ApiProperty } from "@nestjs/swagger";
import { ReportStatus } from "../../generated/prisma/enums";

export class ReviewAuthorDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) displayName!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) avatarFileId!: string | null;
}

export class ReviewDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid" }) orderId!: string;
  @ApiProperty({ type: String, format: "uuid" }) authorId!: string;
  @ApiProperty({ type: String, format: "uuid" }) storeId!: string;
  @ApiProperty({ type: Number }) rating!: number;
  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
  @ApiProperty({ type: Boolean }) isHidden!: boolean;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
}

export class StoreReviewItemDto extends ReviewDto {
  @ApiProperty({ type: ReviewAuthorDto }) author!: ReviewAuthorDto;
}

export class StoreReviewsPageDto {
  @ApiProperty({ type: StoreReviewItemDto, isArray: true }) items!: StoreReviewItemDto[];
  @ApiProperty({ type: String, format: "uuid", nullable: true }) nextCursor!: string | null;
}

export class ReportDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid" }) reporterId!: string;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) reportedUserId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) storeId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) offerId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) orderId!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) reviewId!: string | null;
  @ApiProperty({ type: String }) category!: string;
  @ApiProperty({ type: String }) description!: string;
  @ApiProperty({ enum: ReportStatus, enumName: "ReportStatus" }) status!: ReportStatus;
  @ApiProperty({ type: String, nullable: true }) resolutionNote!: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) resolvedAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
}

export class ReportPageDto {
  @ApiProperty({ type: ReportDto, isArray: true }) items!: ReportDto[];
  @ApiProperty({ type: String, format: "uuid", nullable: true }) nextCursor!: string | null;
}
