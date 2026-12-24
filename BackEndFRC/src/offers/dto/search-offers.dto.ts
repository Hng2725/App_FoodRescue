import { Transform, Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";

export class SearchOffersDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, maxLength: 160 })
  @IsOptional() @IsString() @MaxLength(160) query?: string;
  @ApiPropertyOptional({ type: String, maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsOptional() @IsUUID() storeId?: string;
  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPriceVnd?: number;
  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPriceVnd?: number;
  @ApiPropertyOptional({ type: Number, minimum: -90, maximum: 90 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional({ type: Number, minimum: -180, maximum: 180 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional({ type: Number, minimum: 0.1, maximum: 50 })
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1) @Max(50) radiusKm?: number;
  @ApiPropertyOptional({ type: "array", items: { type: "string", format: "uuid" }, maxItems: 50 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => typeof value === "string" ? value.split(",") : value)
  @IsArray() @ArrayMaxSize(50) @IsUUID("4", { each: true }) excludeAllergenIds?: string[];
}

export class MerchantOffersPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsOptional()
  @IsUUID()
  declare cursor?: string;
}

export class FavoriteTargetDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_object, value) => value !== undefined) @IsUUID() offerId?: string;
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @ValidateIf((_object, value) => value !== undefined) @IsUUID() storeId?: string;
}
