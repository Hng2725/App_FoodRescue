import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { OrderStatus } from "../../generated/prisma/enums";

export class OrderStoreSummaryDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) addressLine!: string;
}

export class OrderItemDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid" }) orderId!: string;
  @ApiProperty({ type: String, format: "uuid" }) offerId!: string;
  @ApiProperty({ type: String }) offerTitleSnapshot!: string;
  @ApiProperty({ type: Number }) unitPriceVnd!: number;
  @ApiProperty({ type: Number }) originalPriceVnd!: number;
  @ApiProperty({ type: Number }) quantity!: number;
  @ApiProperty({ type: Number }) lineTotalVnd!: number;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
}

export class OrderStatusHistoryDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, format: "uuid" }) orderId!: string;
  @ApiProperty({ enum: OrderStatus, enumName: "OrderStatus", nullable: true }) fromStatus!: OrderStatus | null;
  @ApiProperty({ enum: OrderStatus, enumName: "OrderStatus" }) toStatus!: OrderStatus;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) changedByUserId!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
}

export class OrderReviewSummaryDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: Number }) rating!: number;
  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
  @ApiProperty({ type: Boolean }) isHidden!: boolean;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
}

export class OrderDetailDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) orderNumber!: string;
  @ApiProperty({ type: String, format: "uuid" }) buyerId!: string;
  @ApiProperty({ type: String, format: "uuid" }) storeId!: string;
  @ApiProperty({ type: Number }) subtotalVnd!: number;
  @ApiProperty({ type: Number }) discountVnd!: number;
  @ApiProperty({ type: Number }) totalVnd!: number;
  @ApiProperty({ enum: OrderStatus, enumName: "OrderStatus" }) status!: OrderStatus;
  @ApiProperty({ type: String }) pickupCodeLast4!: string;
  @ApiPropertyOptional({ type: String }) pickupCode?: string;
  @ApiProperty({ type: String, format: "date-time" }) pickupWindowStartAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) pickupWindowEndAt!: Date;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) buyerCancellationDeadlineAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) expiresAt!: Date | null;
  @ApiProperty({ type: String, nullable: true }) cancellationReason!: string | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) cancelledAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) completedAt!: Date | null;
  @ApiProperty({ type: String, format: "date-time" }) createdAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) updatedAt!: Date;
  @ApiProperty({ type: OrderStoreSummaryDto }) store!: OrderStoreSummaryDto;
  @ApiProperty({ type: OrderItemDto, isArray: true }) items!: OrderItemDto[];
  @ApiProperty({ type: OrderStatusHistoryDto, isArray: true }) statusHistory!: OrderStatusHistoryDto[];
  @ApiProperty({ type: OrderReviewSummaryDto, nullable: true }) review!: OrderReviewSummaryDto | null;
}

export class OrderPageResponseDto {
  @ApiProperty({ type: OrderDetailDto, isArray: true }) items!: OrderDetailDto[];
  @ApiProperty({ type: String, format: "uuid", nullable: true }) nextCursor!: string | null;
}

export class RegeneratedPickupCodeDto {
  @ApiProperty({ type: String }) pickupCode!: string;
  @ApiProperty({ type: String }) pickupCodeLast4!: string;
}
