import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { CreateReportDto } from "../dto/create-report.dto";

@Injectable()
export class EngagementRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  findOrderForReview(orderId: string) { return this.prisma.order.findUnique({ where: { id: orderId }, select: { id: true, studentId: true, storeId: true, status: true } }); }
  createReview(authorId: string, orderId: string, storeId: string, input: { rating: number; comment?: string }) { return this.prisma.review.create({ data: { authorId, orderId, storeId, rating: input.rating, comment: input.comment?.trim() } }); }
  updateReview(authorId: string, reviewId: string, input: { rating: number; comment?: string }) { return this.prisma.review.updateManyAndReturn({ where: { id: reviewId, authorId }, data: { rating: input.rating, comment: input.comment?.trim() } }); }
  listStoreReviews(storeId: string) { return this.prisma.review.findMany({ where: { storeId, isHidden: false }, include: { author: { select: { id: true, displayName: true, avatarFileId: true } } }, orderBy: { createdAt: "desc" } }); }

  async targetExists(reporterId: string, input: CreateReportDto) {
    if (input.reportedUserId !== undefined) return await this.prisma.user.count({ where: { id: input.reportedUserId, status: { not: "DELETED" } } }) === 1;
    if (input.storeId !== undefined) return await this.prisma.store.count({ where: { id: input.storeId, deletedAt: null } }) === 1;
    if (input.offerId !== undefined) return await this.prisma.offer.count({ where: { id: input.offerId, deletedAt: null, status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED"] } } }) === 1;
    if (input.orderId !== undefined) return await this.prisma.order.count({ where: { id: input.orderId, studentId: reporterId } }) === 1;
    if (input.reviewId !== undefined) return await this.prisma.review.count({ where: { id: input.reviewId, isHidden: false } }) === 1;
    return false;
  }
  createReport(reporterId: string, input: CreateReportDto) { return this.prisma.report.create({ data: { reporterId, reportedUserId: input.reportedUserId, storeId: input.storeId, offerId: input.offerId, orderId: input.orderId, reviewId: input.reviewId, category: input.category.trim(), description: input.description.trim() } }); }
  listReports(reporterId: string) { return this.prisma.report.findMany({ where: { reporterId }, orderBy: { createdAt: "desc" } }); }
}
