import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuthModule } from "../auth/auth.module";
import { OrderNumberService } from "./order-number.service";
import { OrderPolicyService } from "./order-policy.service";
import { MerchantOrdersController } from "./merchant-orders.controller";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { PickupCodeService } from "./pickup-code.service";
import { OrderRepository } from "./repositories/order.repository";

@Module({ imports: [AccessModule, AuthModule], controllers: [OrdersController, MerchantOrdersController], providers: [OrderRepository, OrderNumberService, OrderPolicyService, PickupCodeService, OrdersService], exports: [OrderRepository, PickupCodeService, OrdersService] })
export class OrdersModule {}
