import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsArray, IsEnum, IsOptional, IsUUID } from "class-validator";
import { CursorPageDto } from "../../common/dto/cursor-page.dto";
import { OrderStatus } from "../../generated/prisma/enums";

export class OrderPageDto extends CursorPageDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  @IsUUID()
  declare cursor?: string;

  @ApiPropertyOptional({
    type: String,
    description: "Comma-separated list of order statuses to filter",
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value === "string") {
      const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
      return parts.length > 0 ? parts : undefined;
    }
    return Array.isArray(value) ? value : undefined;
  })
  @IsArray()
  @IsEnum(OrderStatus, { each: true })
  status?: OrderStatus[];
}
