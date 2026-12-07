import { Controller, Get, Inject, Param, Query } from "@nestjs/common";
import { ApiQuery, ApiTags } from "@nestjs/swagger";
import { SearchOffersDto } from "./dto/search-offers.dto";
import { OfferSearchService } from "./offer-search.service";
import { OfferRepository } from "./repositories/offer.repository";

@ApiTags("offers")
@Controller("offers")
export class OffersController {
  constructor(
    @Inject(OfferSearchService) private readonly search: OfferSearchService,
    @Inject(OfferRepository) private readonly offers: OfferRepository,
  ) {}

  @Get()
  @ApiQuery({ type: SearchOffersDto })
  list(@Query() query: SearchOffersDto) { return this.search.search(query); }

  @Get(":offerId")
  get(@Param("offerId") offerId: string) { return this.offers.findPublic(offerId, new Date()); }
}

@ApiTags("stores")
@Controller("stores")
export class PublicStoresController {
  constructor(@Inject(OfferRepository) private readonly offers: OfferRepository) {}
  @Get() list() { return this.offers.listStores().then((items) => ({ items })); }
  @Get(":storeId") get(@Param("storeId") storeId: string) { return this.offers.findStore(storeId); }
}
