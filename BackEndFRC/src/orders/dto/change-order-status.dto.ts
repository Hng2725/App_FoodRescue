import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

enum MerchantOrderAction { CONFIRM = "CONFIRM", READY = "READY", COMPLETE = "COMPLETE", CANCEL = "CANCEL" }

export class ChangeOrderStatusDto {
  @ApiProperty({ enum: MerchantOrderAction, enumName: "MerchantOrderAction" })
  @IsEnum(MerchantOrderAction)
  action!: "CONFIRM" | "READY" | "COMPLETE" | "CANCEL";

  @ApiPropertyOptional({ type: String, minLength: 6, maxLength: 12 })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(12)
  pickupCode?: string;

  @ApiPropertyOptional({ type: String, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelOrderDto {
  @ApiPropertyOptional({ type: String, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
