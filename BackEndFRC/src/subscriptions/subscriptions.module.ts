import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesModule } from "../files/files.module";
import { AdminSubscriptionsController } from "./admin-subscriptions.controller";
import { EntitlementService } from "./entitlement.service";
import { SubscriptionRepository } from "./repositories/subscription.repository";
import { SubscriptionsController } from "./subscriptions.controller";
import { SubscriptionsService } from "./subscriptions.service";

@Module({
  imports: [AccessModule, FilesModule],
  controllers: [SubscriptionsController, AdminSubscriptionsController],
  providers: [SubscriptionRepository, EntitlementService, SubscriptionsService],
  exports: [SubscriptionRepository, EntitlementService, SubscriptionsService],
})
export class SubscriptionsModule {}
