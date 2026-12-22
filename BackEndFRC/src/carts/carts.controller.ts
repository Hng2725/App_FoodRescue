import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CartsService } from "./carts.service";
import { CartViewDto } from "./dto/cart-response.dto";
import { SetCartItemDto } from "./dto/set-cart-item.dto";

@ApiTags("cart")
@ApiBearerAuth()
@Controller("me/cart")
@RequireRoles("BUYER")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class CartsController {
  constructor(@Inject(CartsService) private readonly carts: CartsService) {}

  @Get()
  @ApiEnvelopeResponse(200, CartViewDto)
  get(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.carts.getActive(principal.userId);
  }

  @Put("items/:offerId")
  @ApiBody({ type: SetCartItemDto })
  @ApiEnvelopeResponse(200, CartViewDto)
  set(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("offerId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) offerId: string,
    @Body() input: SetCartItemDto,
  ) {
    return this.carts.setItem(principal.userId, offerId, input.quantity);
  }

  @Delete("items/:offerId")
  @ApiEnvelopeResponse(200, CartViewDto)
  remove(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param("offerId", new ParseUUIDPipe({ errorHttpStatusCode: 404 })) offerId: string,
  ) {
    return this.carts.removeItem(principal.userId, offerId);
  }

  @Delete()
  @ApiEnvelopeResponse(200, CartViewDto)
  clear(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.carts.clear(principal.userId);
  }
}
