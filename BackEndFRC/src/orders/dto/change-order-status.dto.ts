import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

enum MerchantOrderAction { CONFIRM = "CONFIRM", READY = "READY", COMPLETE = "COMPLETE", CANCEL = "CANCEL" }

export class ChangeOrderStatusDto {
  @IsEnum(MerchantOrderAction) action!: "CONFIRM" | "READY" | "COMPLETE" | "CANCEL";
  @IsOptional() @IsString() @MinLength(6) @MaxLength(12) pickupCode?: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CancelOrderDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
