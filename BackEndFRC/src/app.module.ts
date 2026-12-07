import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { AccessModule } from "./access/access.module";
import { parseEnvironment } from "./config/environment";
import { DatabaseModule } from "./database/database.module";
import { HealthModule } from "./health/health.module";
import { FilesModule } from "./files/files.module";
import { StudentsModule } from "./students/students.module";
import { UsersModule } from "./users/users.module";
import { MerchantsModule } from "./merchants/merchants.module";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module";
import { OffersModule } from "./offers/offers.module";
import { CartsModule } from "./carts/carts.module";
import { OrdersModule } from "./orders/orders.module";
import { EngagementModule } from "./engagement/engagement.module";
import { AdminModule } from "./admin/admin.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { JobsModule } from "./jobs/jobs.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: parseEnvironment,
    }),
    DatabaseModule,
    HealthModule,
    AuthModule,
    AccessModule,
    FilesModule,
    UsersModule,
    StudentsModule,
    MerchantsModule,
    SubscriptionsModule,
    OffersModule,
    CartsModule,
    OrdersModule,
    EngagementModule,
    AdminModule,
    NotificationsModule,
    JobsModule,
  ],
  exports: [AuthModule, AccessModule],
})
export class AppModule {}
