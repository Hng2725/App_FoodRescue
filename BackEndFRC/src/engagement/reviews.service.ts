import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { CreateReviewDto } from "./dto/create-review.dto";
import { EngagementRepository } from "./repositories/engagement.repository";

@Injectable()
export class ReviewsService {
  constructor(@Inject(EngagementRepository) private readonly engagement: EngagementRepository) {}

  async create(buyerId: string, orderId: string, input: CreateReviewDto) {
    const order = await this.engagement.findOrderForReview(orderId);
    if (order === null || order.buyerId !== buyerId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    if (order.status !== "COMPLETED") throw new AppError("VALIDATION_ERROR", 409, "Only completed orders can be reviewed");
    try {
      return await this.engagement.createReview(buyerId, orderId, order.storeId, input);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new AppError("REVIEW_ALREADY_EXISTS", 409, "This order was already reviewed");
      }
      throw error;
    }
  }

  async update(authorId: string, reviewId: string, input: CreateReviewDto) {
    const reviews = await this.engagement.updateReview(authorId, reviewId, input);
    if (reviews.length !== 1) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return reviews[0];
  }

  listStore(storeId: string, cursor?: string, limit = 20) {
    return this.engagement.listStoreReviews(storeId, cursor, limit);
  }
}
