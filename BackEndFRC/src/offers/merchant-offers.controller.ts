import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- Nest needs runtime DTOs for query transformation and validation.
import { CursorPageDto } from "../common/dto/cursor-page.dto";
import { CreateOfferDto } from "./dto/create-offer.dto";
import { UpdateOfferDto } from "./dto/update-offer.dto";
import { OffersService } from "./offers.service";

@ApiTags("merchant-offers")
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller("merchants/:merchantId/stores/:storeId/offers")
export class MerchantOffersController {
  constructor(@Inject(OffersService) private readonly offers: OffersService) {}

  @Get()
  list(@CurrentUser() principal: AuthenticatedPrincipal, @Param("merchantId") merchantId: string, @Param("storeId") storeId: string, @Query() page: CursorPageDto) {
    return this.offers.listManaged(principal.userId, merchantId, storeId, page);
  }

  @Post()
  @ApiBody({ type: CreateOfferDto })
  create(@CurrentUser() principal: AuthenticatedPrincipal, @Param("merchantId") merchantId: string, @Param("storeId") storeId: string, @Body() input: CreateOfferDto) {
    return this.offers.create(principal.userId, merchantId, storeId, input);
  }

  @Patch(":offerId")
  @ApiBody({ type: UpdateOfferDto })
  update(@CurrentUser() principal: AuthenticatedPrincipal, @Param("merchantId") merchantId: string, @Param("storeId") storeId: string, @Param("offerId") offerId: string, @Body() input: UpdateOfferDto) {
    return this.offers.update(principal.userId, merchantId, storeId, offerId, input);
  }

  @Post(":offerId/publish")
  publish(@CurrentUser() principal: AuthenticatedPrincipal, @Param("merchantId") merchantId: string, @Param("storeId") storeId: string, @Param("offerId") offerId: string) {
    return this.offers.publish(principal.userId, merchantId, storeId, offerId);
  }

  @Delete(":offerId")
  cancel(@CurrentUser() principal: AuthenticatedPrincipal, @Param("merchantId") merchantId: string, @Param("storeId") storeId: string, @Param("offerId") offerId: string) {
    return this.offers.cancel(principal.userId, merchantId, storeId, offerId);
  }
}
