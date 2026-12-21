import { Body, Controller, Delete, Get, Inject, Param, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { CartsService } from "./carts.service";
import { SetCartItemDto } from "./dto/set-cart-item.dto";

@ApiTags("cart")
@ApiBearerAuth()
@Controller("me/cart")
@RequireRoles("STUDENT")
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
export class CartsController {
  constructor(@Inject(CartsService) private readonly carts: CartsService) {}
  @Get() get(@CurrentUser() principal: AuthenticatedPrincipal) { return this.carts.getActive(principal.userId); }
  @Put("items/:offerId") @ApiBody({ type: SetCartItemDto }) set(@CurrentUser() principal: AuthenticatedPrincipal, @Param("offerId") offerId: string, @Body() input: SetCartItemDto) { return this.carts.setItem(principal.userId, offerId, input.quantity); }
  @Delete("items/:offerId") remove(@CurrentUser() principal: AuthenticatedPrincipal, @Param("offerId") offerId: string) { return this.carts.removeItem(principal.userId, offerId); }
  @Delete() clear(@CurrentUser() principal: AuthenticatedPrincipal) { return this.carts.clear(principal.userId); }
}
