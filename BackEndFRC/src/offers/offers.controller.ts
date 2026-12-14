import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { ApiExtraModels, ApiTags } from "@nestjs/swagger";
import { isUUID } from "class-validator";
import { CursorPageDto } from "../common/dto/cursor-page.dto";
import { AppError } from "../common/errors/app-error";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CatalogAllergensDto, CatalogOfferDto, CatalogOfferPageDto, CatalogStoreDto, CatalogStorePageDto } from "./dto/catalog-responses.dto";
import { SearchOffersDto } from "./dto/search-offers.dto";
import { OfferSearchService } from "./offer-search.service";
import { OfferRepository } from "./repositories/offer.repository";

@ApiTags("offers")
@ApiExtraModels(SearchOffersDto)
@Controller("offers")
export class OffersController {
  constructor(
    @Inject(OfferSearchService) private readonly search: OfferSearchService,
    @Inject(OfferRepository) private readonly offers: OfferRepository,
  ) {}

  @Get()
  @ApiEnvelopeResponse(200, CatalogOfferPageDto)
  list(@Query() query: SearchOffersDto) { return this.search.search(query); }

  @Get("allergens")
  @ApiEnvelopeResponse(200, CatalogAllergensDto)
  allergens() { return this.offers.listAllergens().then(items => ({ items })); }

  @Get(":offerId")
  @ApiEnvelopeResponse(200, CatalogOfferDto, true)
  get(@Param("offerId", ParseUUIDPipe) offerId: string) { return this.offers.findPublic(offerId, new Date()); }
}

@ApiTags("stores")
@ApiExtraModels(CursorPageDto)
@Controller("stores")
export class PublicStoresController {
  constructor(@Inject(OfferRepository) private readonly offers: OfferRepository) {}
  @Get()
  @ApiEnvelopeResponse(200, CatalogStorePageDto)
  async list(@Query() {limit, cursor}: CursorPageDto) {
    if (cursor !== undefined && !isUUID(cursor)) throw new AppError("VALIDATION_ERROR", 400, "Invalid cursor");
    const rows = await this.offers.listStores(limit + 1, cursor);
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items.at(-1)!.id : null };
  }
  @Get(":storeId")
  @ApiEnvelopeResponse(200, CatalogStoreDto, true)
  get(@Param("storeId", ParseUUIDPipe) storeId: string) { return this.offers.findStore(storeId); }
}
