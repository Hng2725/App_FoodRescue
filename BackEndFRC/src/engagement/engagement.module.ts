import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { EngagementRepository } from "./repositories/engagement.repository";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";
import { ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

@Module({ imports: [AccessModule], controllers: [ReviewsController, ReportsController], providers: [EngagementRepository, ReviewsService, ReportsService], exports: [EngagementRepository, ReviewsService, ReportsService] })
export class EngagementModule {}
