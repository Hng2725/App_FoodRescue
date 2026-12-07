import { describe, expect, it, vi } from "vitest";
import { OutboxWorkerService } from "../../../src/notifications/outbox/outbox-worker.service";

describe("OutboxWorkerService", () => {
  it("marks a delivered event processed", async () => {
    const repository = { claimBatch: vi.fn().mockResolvedValue([{ id: "event", eventType: "order.created", attempts: 1 }]), markProcessed: vi.fn(), reschedule: vi.fn() };
    const registry = { dispatch: vi.fn().mockResolvedValue(undefined) };
    const worker = new OutboxWorkerService(repository as never, registry as never);
    expect(await worker.runBatch(10)).toEqual({ claimed: 1, processed: 1, failed: 0 });
    expect(repository.markProcessed).toHaveBeenCalledWith("event", expect.any(Date));
  });
  it("reschedules temporary failures without throwing the batch", async () => {
    const repository = { claimBatch: vi.fn().mockResolvedValue([{ id: "event", eventType: "order.created", attempts: 2 }]), markProcessed: vi.fn(), reschedule: vi.fn() };
    const registry = { dispatch: vi.fn().mockRejectedValue(new Error("quota")) };
    const worker = new OutboxWorkerService(repository as never, registry as never);
    expect(await worker.runBatch(10)).toEqual({ claimed: 1, processed: 0, failed: 1 });
    expect(repository.reschedule).toHaveBeenCalled();
  });
});
