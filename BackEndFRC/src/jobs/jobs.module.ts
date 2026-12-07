import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { NotificationsModule } from "../notifications/notifications.module";
import { OrdersModule } from "../orders/orders.module";
import { RetentionJobsService } from "./retention-jobs.service";
import { StartupCatchupService } from "./startup-catchup.service";
import { TemporalJobsService } from "./temporal-jobs.service";

@Module({ imports: [ScheduleModule.forRoot(), OrdersModule, NotificationsModule], providers: [TemporalJobsService, RetentionJobsService, StartupCatchupService], exports: [TemporalJobsService, RetentionJobsService, StartupCatchupService] })
export class JobsModule {}
