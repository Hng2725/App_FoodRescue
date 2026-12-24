import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class BusinessHourDto {
  @IsInt() @Min(0) @Max(6) dayOfWeek!: number;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) opensAt?: string;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) closesAt?: string;
  @IsBoolean() isClosed!: boolean;
}

export class CreateStoreDto {
  @IsString() @MinLength(1) @MaxLength(40) code!: string;
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(180) slug!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsString() @MinLength(2) @MaxLength(255) addressLine!: string;
  @IsOptional() @IsString() @MaxLength(100) ward?: string;
  @IsOptional() @IsString() @MaxLength(100) district?: string;
  @IsString() @MinLength(2) @MaxLength(100) city!: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) @ApiPropertyOptional({ type: Number, minimum: -90, maximum: 90 }) latitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) @ApiPropertyOptional({ type: Number, minimum: -180, maximum: 180 }) longitude?: number;
  @IsOptional() @IsUUID() coverFileId?: string;

  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => BusinessHourDto)
  businessHours!: BusinessHourDto[];
}
