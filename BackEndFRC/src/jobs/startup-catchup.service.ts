import { Inject, Injectable, type OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Interval } from "@nestjs/schedule";
import { OutboxWorkerService } from "../notifications/outbox/outbox-worker.service";
import { RetentionJobsService } from "./retention-jobs.service";
import { TemporalJobsService } from "./temporal-jobs.service";

@Injectable()
export class StartupCatchupService implements OnApplicationBootstrap {
  constructor(@Inject(ConfigService) private readonly config: ConfigService, @Inject(TemporalJobsService) private readonly temporal: TemporalJobsService, @Inject(RetentionJobsService) private readonly retention: RetentionJobsService, @Inject(OutboxWorkerService) private readonly outbox: OutboxWorkerService) {}
  async onApplicationBootstrap() { if (this.config.get<string>("NODE_ENV") !== "test") await this.catchUp(); }
  @Interval(30_000) async deliverOutbox() { await this.outbox.runBatch(25); }
  @Interval(60_000) async temporalCatchUp() { await this.temporal.catchUp(new Date(), 100); }
  @Interval(24 * 60 * 60 * 1000) async retentionCatchUp() { await this.retention.purge(); }
  async catchUp() { const temporal = await this.temporal.catchUp(); const outbox = await this.outbox.runBatch(100); return { temporal, outbox }; }
}
