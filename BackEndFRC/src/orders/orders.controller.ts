import { Body, Controller, Get, Headers, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiHeader, ApiQuery, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CancelOrderDto } from "./dto/change-order-status.dto";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { OrderPageDto } from "./dto/order-page.dto";
import { OrderDetailDto, OrderPageResponseDto, RegeneratedPickupCodeDto } from "./dto/order-response.dto";
import { PlaceOrderDto } from "./dto/place-order.dto";
import { OrdersService } from "./orders.service";

@ApiTags("orders")
@ApiBearerAuth()
@Controller("orders")
@RequireRoles("BUYER")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Post()
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiBody({ type: PlaceOrderDto })
  @ApiEnvelopeResponse(201, OrderDetailDto)
  place(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Headers("idempotency-key") key: string | undefined,
    @Body() input: PlaceOrderDto,
  ) {
    return this.orders.placeOrder(principal, input.cartId, key);
  }

  @Get()
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } })
  @ApiEnvelopeResponse(200, OrderPageResponseDto)
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Query() query: OrderPageDto) {
    return this.orders.list(principal.userId, query.cursor, query.limit, query.status);
  }

  @Get(":orderId")
  @ApiEnvelopeResponse(200, OrderDetailDto)
  get(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
  ) {
    return this.orders.get(principal.userId, orderId);
  }

  @Post(":orderId/cancel")
  @ApiBody({ type: CancelOrderDto })
  @ApiEnvelopeResponse(201, OrderDetailDto)
  cancel(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
    @Body() input: CancelOrderDto,
  ) {
    return this.orders.cancelByBuyer(principal.userId, orderId, input.reason);
  }

  @Post(":orderId/pickup-code/regenerate")
  @ApiEnvelopeResponse(201, RegeneratedPickupCodeDto)
  regenerate(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("orderId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) orderId: string,
  ) {
    return this.orders.regeneratePickupCode(principal.userId, orderId);
  }
}
