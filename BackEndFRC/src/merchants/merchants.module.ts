import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { MerchantRepository } from "./repositories/merchant.repository";
import { MerchantsController } from "./merchants.controller";
import { MerchantsService } from "./merchants.service";
import { StaffController, StaffInvitationsController } from "./staff.controller";
import { StaffService } from "./staff.service";
import { StoresController } from "./stores.controller";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [AccessModule, AuthModule, SubscriptionsModule],
  controllers: [
    MerchantsController,
    StoresController,
    StaffController,
    StaffInvitationsController,
  ],
  providers: [MerchantRepository, MerchantsService, StaffService],
  exports: [MerchantRepository, MerchantsService, StaffService],
})
export class MerchantsModule {}
