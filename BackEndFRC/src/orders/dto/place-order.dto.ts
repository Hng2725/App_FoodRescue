import { ApiProperty } from "@nestjs/swagger";
import { IsUUID } from "class-validator";

export class PlaceOrderDto {
  @ApiProperty({ type: String, format: "uuid" })
  @IsUUID()
  cartId!: string;
}
