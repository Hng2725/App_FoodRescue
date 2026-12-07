import { Allow, IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from "class-validator";
import { Type } from "class-transformer";
export class UpdateSystemSettingDto { @Allow() value!: unknown; @IsOptional() @IsString() @MaxLength(500) description?: string; }
export class UpsertPlanDto { @IsString() @MaxLength(40) code!: string; @IsString() @MaxLength(100) name!: string; @Type(() => Number) @IsInt() @Min(0) priceVnd!: number; @Type(() => Number) @IsInt() @Min(1) durationDays!: number; @Type(() => Number) @IsInt() @Min(1) branchLimit!: number; @Type(() => Number) @IsInt() @Min(0) staffLimit!: number; @Type(() => Number) @IsInt() @Min(1) offerLimitPerDay!: number; @IsOptional() @IsBoolean() isActive?: boolean; }
