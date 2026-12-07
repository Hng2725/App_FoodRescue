import { Inject, Injectable } from "@nestjs/common";
import { NotificationRepository } from "../repositories/notification.repository";
import { OutboxHandlerRegistry } from "./outbox-handler.registry";

@Injectable()
export class OutboxWorkerService {
  constructor(@Inject(NotificationRepository) private readonly repository: NotificationRepository, @Inject(OutboxHandlerRegistry) private readonly registry: OutboxHandlerRegistry) {}
  claimBatch(limit: number) { return this.repository.claimBatch(limit); }
  async runBatch(limit = 25) {
    const events = await this.claimBatch(limit);
    let processed = 0;
    let failed = 0;
    for (const event of events) {
      try { await this.registry.dispatch(event); await this.repository.markProcessed(event.id, new Date()); processed += 1; }
      catch (error) { await this.repository.reschedule(event, error instanceof Error ? error.message : "Unknown delivery error"); failed += 1; }
    }
    return { claimed: events.length, processed, failed };
  }
}
