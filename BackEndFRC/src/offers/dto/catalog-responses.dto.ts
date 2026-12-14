import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CatalogAllergenDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class CatalogAllergensDto {
  @ApiProperty({ type: [CatalogAllergenDto] }) items!: CatalogAllergenDto[];
}

class OfferAllergenDto {
  @ApiProperty({ type: CatalogAllergenDto }) allergen!: CatalogAllergenDto;
}

class OfferImageDto {
  @ApiProperty({ type: String, format: "uuid" }) fileId!: string;
}

class OfferStoreDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) city!: string;
  @ApiProperty({ type: String }) addressLine!: string;
}

export class CatalogOfferDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: Number }) originalPriceVnd!: number;
  @ApiProperty({ type: Number }) rescuePriceVnd!: number;
  @ApiProperty({ type: Number }) availableQuantity!: number;
  @ApiProperty({ type: String, format: "date-time" }) pickupStartAt!: string;
  @ApiProperty({ type: String, format: "date-time" }) pickupEndAt!: string;
  @ApiProperty({ type: OfferStoreDto }) store!: OfferStoreDto;
  @ApiProperty({ type: [OfferImageDto] }) images!: OfferImageDto[];
  @ApiProperty({ type: [OfferAllergenDto] }) allergens!: OfferAllergenDto[];
  @ApiPropertyOptional({ type: Number, nullable: true }) distanceKm?: number | null;
}

export class CatalogOfferPageDto {
  @ApiProperty({ type: [CatalogOfferDto] }) items!: CatalogOfferDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class CatalogStoreDto extends OfferStoreDto {
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "uuid" }) coverFileId!: string | null;
}

export class CatalogStorePageDto {
  @ApiProperty({ type: [CatalogStoreDto] }) items!: CatalogStoreDto[];
  @ApiProperty({ type: String, nullable: true }) nextCursor!: string | null;
}

export class FavoriteIdDto {
  @ApiProperty({ type: String, format: "uuid" }) id!: string;
  @ApiProperty({ type: String, nullable: true, format: "uuid" }) offerId!: string | null;
  @ApiProperty({ type: String, nullable: true, format: "uuid" }) storeId!: string | null;
}

class CatalogFavoriteDto extends FavoriteIdDto {
  @ApiProperty({ type: CatalogOfferDto, nullable: true }) offer!: CatalogOfferDto | null;
  @ApiProperty({ type: CatalogStoreDto, nullable: true }) store!: CatalogStoreDto | null;
}

export class CatalogFavoritesDto {
  @ApiProperty({ type: [CatalogFavoriteDto] }) items!: CatalogFavoriteDto[];
}

export class RemovedFavoriteDto {
  @ApiProperty({ type: Number }) count!: number;
}
