import { Body, Controller, Delete, Get, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { FavoriteTargetDto } from "./dto/search-offers.dto";
import { OffersService } from "./offers.service";

@ApiTags("favorites")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("me/favorites")
export class FavoritesController {
  constructor(@Inject(OffersService) private readonly offers: OffersService) {}
  @Get() list(@CurrentUser() principal: AuthenticatedPrincipal) { return this.offers.listFavorites(principal.userId).then((items) => ({ items })); }
  @Post() @ApiBody({ type: FavoriteTargetDto }) add(@CurrentUser() principal: AuthenticatedPrincipal, @Body() input: FavoriteTargetDto) { return this.offers.addFavorite(principal.userId, input); }
  @Delete(":favoriteId") remove(@CurrentUser() principal: AuthenticatedPrincipal, @Param("favoriteId") favoriteId: string) { return this.offers.removeFavorite(principal.userId, favoriteId); }
}
