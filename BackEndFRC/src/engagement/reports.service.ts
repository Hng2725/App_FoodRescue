import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { CreateReportDto } from "./dto/create-report.dto";
import { EngagementRepository } from "./repositories/engagement.repository";

@Injectable()
export class ReportsService {
  constructor(@Inject(EngagementRepository) private readonly engagement: EngagementRepository) {}

  async create(reporterId: string, input: CreateReportDto) {
    const targets = [input.reportedUserId, input.storeId, input.offerId, input.orderId, input.reviewId].filter((value) => value !== undefined);
    if (targets.length !== 1) throw new AppError("VALIDATION_ERROR", 400, "Choose exactly one report target");
    if (!input.category.trim() || !input.description.trim()) {
      throw new AppError("VALIDATION_ERROR", 400, "Category and description are required");
    }
    if (input.reportedUserId === reporterId) {
      throw new AppError("VALIDATION_ERROR", 400, "Cannot report your own account");
    }
    if (!await this.engagement.targetExists(reporterId, input)) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return this.engagement.createReport(reporterId, input);
  }

  listMine(reporterId: string, cursor?: string, limit = 20) {
    return this.engagement.listReports(reporterId, cursor, limit);
  }
}
