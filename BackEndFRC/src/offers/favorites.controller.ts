import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { RequireRoles } from "../access/decorators/require-roles.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { GlobalRoleGuard } from "../access/guards/global-role.guard";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CatalogFavoritesDto, FavoriteIdDto, RemovedFavoriteDto } from "./dto/catalog-responses.dto";
import { FavoriteTargetDto } from "./dto/search-offers.dto";
import { OffersService } from "./offers.service";

@ApiTags("favorites")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, GlobalRoleGuard)
@RequireRoles("BUYER")
@Controller("me/favorites")
export class FavoritesController {
  constructor(@Inject(OffersService) private readonly offers: OffersService) {}
  @Get()
  @ApiEnvelopeResponse(200, CatalogFavoritesDto)
  list(@CurrentUser() principal: AuthenticatedPrincipal) { return this.offers.listFavorites(principal.userId).then((items) => ({ items })); }

  @Post()
  @ApiBody({ type: FavoriteTargetDto })
  @ApiEnvelopeResponse(201, FavoriteIdDto)
  add(@CurrentUser() principal: AuthenticatedPrincipal, @Body() input: FavoriteTargetDto) { return this.offers.addFavorite(principal.userId, input); }

  @Delete(":favoriteId")
  @ApiEnvelopeResponse(200, RemovedFavoriteDto)
  remove(@CurrentUser() principal: AuthenticatedPrincipal, @Param("favoriteId", ParseUUIDPipe) favoriteId: string) { return this.offers.removeFavorite(principal.userId, favoriteId); }
}
