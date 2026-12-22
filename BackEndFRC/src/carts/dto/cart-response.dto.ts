import { ApiProperty } from "@nestjs/swagger";

export class CartItemDto {
  @ApiProperty({ type: String, format: "uuid" }) offerId!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: Number }) quantity!: number;
  @ApiProperty({ type: Number }) unitPriceVnd!: number;
  @ApiProperty({ type: Number }) lineTotalVnd!: number;
  @ApiProperty({ type: Number }) availableQuantity!: number;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) imageFileId!: string | null;
  @ApiProperty({ type: [String] }) warnings!: string[];
}

export class CartViewDto {
  @ApiProperty({ type: String, format: "uuid", nullable: true }) id!: string | null;
  @ApiProperty({ type: String, format: "uuid", nullable: true }) storeId!: string | null;
  @ApiProperty({ type: String, nullable: true }) storeName!: string | null;
  @ApiProperty({ type: CartItemDto, isArray: true }) items!: CartItemDto[];
  @ApiProperty({ type: Number }) previewTotalVnd!: number;
  @ApiProperty({ type: Boolean, enum: [false] }) authoritative!: false;
}
