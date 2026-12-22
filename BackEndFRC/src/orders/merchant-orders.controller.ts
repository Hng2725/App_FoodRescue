import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { ChangeOrderStatusDto } from "./dto/change-order-status.dto";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { OrderPageDto } from "./dto/order-page.dto";
import { OrderDetailDto, OrderPageResponseDto } from "./dto/order-response.dto";
import { OrdersService } from "./orders.service";

@ApiTags("merchant-orders")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("stores/:storeId/orders")
export class MerchantOrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Get()
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, OrderPageResponseDto)
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
    @Query() query: OrderPageDto,
  ) {
    return this.orders.listStoreOrders(principal.userId, storeId, query.cursor, query.limit);
  }

  @Get(":orderId")
  @ApiEnvelopeResponse(200, OrderDetailDto)
  get(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
  ) {
    return this.orders.getStoreOrder(principal.userId, storeId, orderId);
  }

  @Post(":orderId/status")
  @ApiBody({ type: ChangeOrderStatusDto })
  @ApiEnvelopeResponse(201, OrderDetailDto)
  change(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("storeId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) storeId: string,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
    @Body() input: ChangeOrderStatusDto,
  ) {
    return this.orders.changeByMerchant(principal.userId, storeId, orderId, input);
  }
}
