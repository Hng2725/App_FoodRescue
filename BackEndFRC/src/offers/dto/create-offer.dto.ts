import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsDateString, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from "class-validator";

export class CreateOfferDto {
  @IsString() @MaxLength(160) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @Type(() => Number) @IsInt() @Min(1) originalPriceVnd!: number;
  @Type(() => Number) @IsInt() @Min(0) rescuePriceVnd!: number;
  @Type(() => Number) @IsInt() @Min(1) initialQuantity!: number;
  @IsDateString() pickupStartAt!: string;
  @IsDateString() pickupEndAt!: string;
  @IsArray() @ArrayMaxSize(8) @IsUUID("4", { each: true }) imageFileIds: string[] = [];
  @IsArray() @ArrayMaxSize(30) @IsUUID("4", { each: true }) allergenIds: string[] = [];
}
