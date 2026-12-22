import { describe, expect, it, vi } from "vitest";
import { ReviewsService } from "../../../src/engagement/reviews.service";

describe("ReviewsService", () => {
  it("allows only the owning buyer to review a completed order", async () => {
    const repository = { findOrderForReview: vi.fn().mockResolvedValue({ id: "order", buyerId: "other", status: "COMPLETED" }) };
    const service = new ReviewsService(repository as never);
    await expect(service.create("buyer", "order", { rating: 5 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("rejects a non-completed order", async () => {
    const repository = { findOrderForReview: vi.fn().mockResolvedValue({ id: "order", buyerId: "buyer", status: "READY_FOR_PICKUP" }) };
    const service = new ReviewsService(repository as never);
    await expect(service.create("buyer", "order", { rating: 5 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
  it("maps duplicate order review constraint errors to REVIEW_ALREADY_EXISTS", async () => {
    const repository = {
      findOrderForReview: vi.fn().mockResolvedValue({ id: "order", buyerId: "buyer", storeId: "store", status: "COMPLETED" }),
      createReview: vi.fn().mockRejectedValue({ code: "P2002" }),
    };
    const service = new ReviewsService(repository as never);
    await expect(service.create("buyer", "order", { rating: 5 })).rejects.toMatchObject({ code: "REVIEW_ALREADY_EXISTS", status: 409 });
  });
});
