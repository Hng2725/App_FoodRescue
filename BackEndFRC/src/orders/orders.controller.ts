import { Body, Controller, Get, Headers, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiHeader, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { PlaceOrderDto } from "./dto/place-order.dto";
import { CancelOrderDto } from "./dto/change-order-status.dto";
import { OrdersService } from "./orders.service";

@ApiTags("orders")
@ApiBearerAuth()
@Controller("orders")
@RequireRoles("STUDENT")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}
  @Post() @ApiHeader({ name: "Idempotency-Key", required: true }) @ApiBody({ type: PlaceOrderDto }) place(@CurrentUser() principal: AuthenticatedPrincipal, @Headers("idempotency-key") key: string | undefined, @Body() input: PlaceOrderDto) { return this.orders.placeOrder(principal, input.cartId, key); }
  @Get() list(@CurrentUser() principal: AuthenticatedPrincipal) { return this.orders.list(principal.userId); }
  @Get(":orderId") get(@CurrentUser() principal: AuthenticatedPrincipal, @Param("orderId") orderId: string) { return this.orders.get(principal.userId, orderId); }
  @Post(":orderId/cancel") @ApiBody({ type: CancelOrderDto }) cancel(@CurrentUser() principal: AuthenticatedPrincipal, @Param("orderId") orderId: string, @Body() input: CancelOrderDto) { return this.orders.cancelByStudent(principal.userId, orderId, input.reason); }
  @Post(":orderId/pickup-code/regenerate") regenerate(@CurrentUser() principal: AuthenticatedPrincipal, @Param("orderId") orderId: string) { return this.orders.regeneratePickupCode(principal.userId, orderId); }
}
