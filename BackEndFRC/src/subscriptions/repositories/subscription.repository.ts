import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../database/prisma.service";

@Injectable()
export class SubscriptionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { priceVnd: "asc" },
    });
  }

  async getEntitlementSnapshot(merchantId: string, at: Date) {
    const subscription = await this.prisma.merchantSubscription.findFirst({
      where: {
        merchantId,
        status: "ACTIVE",
        startsAt: { lte: at },
        endsAt: { gt: at },
      },
      include: { plan: true },
      orderBy: { endsAt: "desc" },
    });
    if (subscription === null) return null;
    const localDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(at);
    const dayStart = new Date(`${localDate}T00:00:00+07:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const [branches, staff, dailyOffers] = await Promise.all([
      this.prisma.store.count({ where: { merchantId, deletedAt: null } }),
      this.prisma.merchantMembership.count({
        where: { merchantId, status: "ACTIVE", role: { not: "OWNER" } },
      }),
      this.prisma.offer.count({
        where: {
          store: { merchantId },
          deletedAt: null,
          status: { in: ["PUBLISHED", "SOLD_OUT", "ENDED"] },
          publishAt: { gte: dayStart, lt: dayEnd },
        },
      }),
    ]);
    return {
      subscriptionId: subscription.id,
      planCode: subscription.plan.code,
      startsAt: subscription.startsAt,
      endsAt: subscription.endsAt,
      limits: {
        branches: subscription.plan.branchLimit,
        staff: subscription.plan.staffLimit,
        dailyOffers: subscription.plan.offerLimitPerDay,
      },
      usage: { branches, staff, dailyOffers },
    };
  }

  getPlan(id: string) {
    return this.prisma.subscriptionPlan.findUnique({ where: { id } });
  }

  createPayment(input: {
    merchantId: string;
    planId: string;
    amountVnd: number;
    provider: string;
    transactionRef?: string;
    proofFileId: string;
  }) {
    return this.prisma.subscriptionPayment.create({ data: input });
  }

  listMerchantPayments(merchantId: string) {
    return this.prisma.subscriptionPayment.findMany({
      where: { merchantId },
      include: {
        plan: { select: { id: true, code: true, name: true, durationDays: true } },
        proofFile: { select: { id: true, originalName: true, mimeType: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  }

  listPendingPayments() {
    return this.prisma.subscriptionPayment.findMany({
      where: { status: "PENDING" },
      include: {
        merchant: true,
        plan: true,
        proofFile: {
          select: { id: true, originalName: true, mimeType: true, category: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async reviewPayment(input: {
    paymentId: string;
    reviewerId: string;
    decision: "APPROVED" | "REJECTED";
    rejectionReason?: string;
    now: Date;
  }) {
    return this.prisma.$transaction(async (transaction) => {
      const payment = await transaction.subscriptionPayment.findUnique({
        where: { id: input.paymentId },
        include: { plan: true },
      });
      if (payment === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      const locked = await transaction.subscriptionPayment.updateMany({
        where: { id: input.paymentId, status: "PENDING" },
        data: {
          status: input.decision,
          reviewedAt: input.now,
          reviewedById: input.reviewerId,
          rejectionReason: input.rejectionReason,
        },
      });
      if (locked.count !== 1) {
        throw new AppError("PAYMENT_ALREADY_REVIEWED", 409, "Payment was already reviewed");
      }
      if (input.decision === "REJECTED") {
        await transaction.auditLog.create({
          data: {
            actorUserId: input.reviewerId,
            merchantId: payment.merchantId,
            action: "subscription.payment.rejected",
            entityType: "SubscriptionPayment",
            entityId: payment.id,
            before: { status: payment.status },
            after: { status: "REJECTED", rejectionReason: input.rejectionReason },
          },
        });
        return { paymentId: payment.id, status: "REJECTED" as const };
      }

      const current = await transaction.merchantSubscription.findFirst({
        where: {
          merchantId: payment.merchantId,
          status: "ACTIVE",
          endsAt: { gt: input.now },
        },
        orderBy: { endsAt: "desc" },
      });
      const startsAt = current?.endsAt ?? input.now;
      const endsAt = new Date(
        startsAt.getTime() + payment.plan.durationDays * 24 * 60 * 60 * 1000,
      );
      const subscription = current === null
        ? await transaction.merchantSubscription.create({
            data: {
              merchantId: payment.merchantId,
              planId: payment.planId,
              status: "ACTIVE",
              startsAt,
              endsAt,
            },
          })
        : await transaction.merchantSubscription.update({
            where: { id: current.id },
            data: { planId: payment.planId, endsAt },
          });
      await transaction.subscriptionPayment.update({
        where: { id: payment.id },
        data: { subscriptionId: subscription.id },
      });
      await transaction.auditLog.create({
        data: {
          actorUserId: input.reviewerId,
          merchantId: payment.merchantId,
          action: "subscription.payment.approved",
          entityType: "SubscriptionPayment",
          entityId: payment.id,
          after: { subscriptionId: subscription.id, endsAt: endsAt.toISOString() },
        },
      });
      await transaction.outboxEvent.create({
        data: {
          aggregateType: "MerchantSubscription",
          aggregateId: subscription.id,
          eventType: "subscription.activated",
          payload: { merchantId: payment.merchantId, subscriptionId: subscription.id },
        },
      });
      return subscription;
    });
  }
}
