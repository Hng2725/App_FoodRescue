import { describe, expect, it, vi } from "vitest";
import { ReviewsService } from "../../../src/engagement/reviews.service";

describe("ReviewsService", () => {
  it("allows only the owning student to review a completed order", async () => {
    const repository = { findOrderForReview: vi.fn().mockResolvedValue({ id: "order", studentId: "other", status: "COMPLETED" }) };
    const service = new ReviewsService(repository as never);
    await expect(service.create("student", "order", { rating: 5 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("rejects a non-completed order", async () => {
    const repository = { findOrderForReview: vi.fn().mockResolvedValue({ id: "order", studentId: "student", status: "READY_FOR_PICKUP" }) };
    const service = new ReviewsService(repository as never);
    await expect(service.create("student", "order", { rating: 5 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
