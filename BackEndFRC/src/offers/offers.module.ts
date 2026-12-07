import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesModule } from "../files/files.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { FavoritesController } from "./favorites.controller";
import { MerchantOffersController } from "./merchant-offers.controller";
import { OfferSearchService } from "./offer-search.service";
import { OffersController, PublicStoresController } from "./offers.controller";
import { OffersService } from "./offers.service";
import { OfferRepository } from "./repositories/offer.repository";

@Module({
  imports: [AccessModule, FilesModule, SubscriptionsModule],
  controllers: [OffersController, PublicStoresController, MerchantOffersController, FavoritesController],
  providers: [OfferRepository, OfferSearchService, OffersService],
  exports: [OfferRepository, OfferSearchService, OffersService],
})
export class OffersModule {}
