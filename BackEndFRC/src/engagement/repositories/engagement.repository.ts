import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { CreateReportDto } from "../dto/create-report.dto";

@Injectable()
export class EngagementRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findOrderForReview(orderId: string) {
    return this.prisma.order.findUnique({ where: { id: orderId }, select: { id: true, buyerId: true, storeId: true, status: true } });
  }

  createReview(authorId: string, orderId: string, storeId: string, input: { rating: number; comment?: string }) {
    return this.prisma.review.create({ data: { authorId, orderId, storeId, rating: input.rating, comment: input.comment?.trim() || null } });
  }

  updateReview(authorId: string, reviewId: string, input: { rating: number; comment?: string }) {
    return this.prisma.review.updateManyAndReturn({ where: { id: reviewId, authorId, isHidden: false }, data: { rating: input.rating, comment: input.comment?.trim() || null } });
  }

  async listStoreReviews(storeId: string, cursor?: string, limit = 20) {
    let pivot: { id: string; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.review.findFirst({ where: { id: cursor, storeId, isHidden: false }, select: { id: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.review.findMany({
      where: {
        storeId,
        isHidden: false,
        ...(pivot === null ? {} : { OR: [{ createdAt: { lt: pivot.createdAt } }, { createdAt: pivot.createdAt, id: { lt: pivot.id } }] }),
      },
      include: { author: { select: { id: true, displayName: true, avatarFileId: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }

  async targetExists(reporterId: string, input: CreateReportDto) {
    if (input.reportedUserId !== undefined) {
      if (input.reportedUserId === reporterId) return false;
      return await this.prisma.user.count({ where: { id: input.reportedUserId, status: { not: "DELETED" } } }) === 1;
    }
    if (input.storeId !== undefined) return await this.prisma.store.count({ where: { id: input.storeId, deletedAt: null, status: "ACTIVE" } }) === 1;
    if (input.offerId !== undefined) return await this.prisma.offer.count({ where: { id: input.offerId, deletedAt: null, status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED"] } } }) === 1;
    if (input.orderId !== undefined) return await this.prisma.order.count({ where: { id: input.orderId, buyerId: reporterId } }) === 1;
    if (input.reviewId !== undefined) return await this.prisma.review.count({ where: { id: input.reviewId, isHidden: false } }) === 1;
    return false;
  }

  createReport(reporterId: string, input: CreateReportDto) {
    return this.prisma.report.create({
      data: {
        reporterId,
        reportedUserId: input.reportedUserId,
        storeId: input.storeId,
        offerId: input.offerId,
        orderId: input.orderId,
        reviewId: input.reviewId,
        category: input.category.trim(),
        description: input.description.trim(),
      },
    });
  }

  async listReports(reporterId: string, cursor?: string, limit = 20) {
    let pivot: { id: string; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.report.findFirst({ where: { id: cursor, reporterId }, select: { id: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.report.findMany({
      where: {
        reporterId,
        ...(pivot === null ? {} : { OR: [{ createdAt: { lt: pivot.createdAt } }, { createdAt: pivot.createdAt, id: { lt: pivot.id } }] }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }
}
