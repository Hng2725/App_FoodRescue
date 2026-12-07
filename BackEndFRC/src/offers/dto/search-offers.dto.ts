import { Type } from "class-transformer";
import { IsArray, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";

export class SearchOffersDto extends CursorPageDto {
  @IsOptional() @IsString() query?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minPriceVnd?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxPriceVnd?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1) @Max(50) radiusKm?: number;
  @IsOptional() @IsArray() @IsUUID("4", { each: true }) excludeAllergenIds?: string[];
}

export class FavoriteTargetDto {
  @IsOptional() @IsUUID() offerId?: string;
  @IsOptional() @IsUUID() storeId?: string;
}
