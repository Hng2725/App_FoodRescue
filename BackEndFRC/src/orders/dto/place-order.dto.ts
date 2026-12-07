import { IsUUID } from "class-validator";

export class PlaceOrderDto {
  @IsUUID()
  cartId!: string;
}
