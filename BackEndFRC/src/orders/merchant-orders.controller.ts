import { Body, Controller, Get, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ChangeOrderStatusDto } from "./dto/change-order-status.dto";
import { OrdersService } from "./orders.service";

@ApiTags("merchant-orders")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("stores/:storeId/orders")
export class MerchantOrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}
  @Get() list(@CurrentUser() principal: AuthenticatedPrincipal, @Param("storeId") storeId: string) { return this.orders.listStoreOrders(principal.userId, storeId); }
  @Post(":orderId/status") @ApiBody({ type: ChangeOrderStatusDto }) change(@CurrentUser() principal: AuthenticatedPrincipal, @Param("storeId") storeId: string, @Param("orderId") orderId: string, @Body() input: ChangeOrderStatusDto) { return this.orders.changeByMerchant(principal.userId, storeId, orderId, input); }
}
