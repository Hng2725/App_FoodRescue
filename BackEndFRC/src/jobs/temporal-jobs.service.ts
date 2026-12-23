import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { OrdersService } from "../orders/orders.service";

@Injectable()
export class TemporalJobsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(OrdersService) private readonly orders: OrdersService) {}
  async catchUp(now = new Date(), limit = 100) {
    const [offers, subscriptions, expiredOrders] = await Promise.all([
      this.prisma.offer.updateMany({ where: { status: { in: ["PUBLISHED", "SCHEDULED", "SOLD_OUT"] }, pickupEndAt: { lte: now } }, data: { status: "ENDED" }, limit }),
      this.prisma.merchantSubscription.updateMany({ where: { status: "ACTIVE", endsAt: { lte: now } }, data: { status: "EXPIRED" }, limit }),
      this.prisma.order.findMany({ where: { status: { in: ["PENDING", "CONFIRMED", "READY_FOR_PICKUP"] }, expiresAt: { lte: now } }, select: { id: true }, orderBy: { expiresAt: "asc" }, take: limit }),
    ]);
    let orders = 0;
    for (const order of expiredOrders) { try { await this.orders.expireOrder(order.id, now); orders += 1; } catch { /* another worker won */ } }
    return { offers: offers.count, subscriptions: subscriptions.count, orders };
  }
}
