import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { buyerCancellationDeadline } from "../../common/settings/buyer-cancellation";
import { PrismaService } from "../../database/prisma.service";
import type { OrderStatus } from "../../generated/prisma/enums";
import { calculateOrderPricing } from "../order-pricing";

const orderInclude = {
  items: true,
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  store: { select: { id: true, name: true, addressLine: true } },
  review: { select: { id: true, rating: true, comment: true, isHidden: true, createdAt: true, updatedAt: true } },
};

@Injectable()
export class OrderRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findByIdempotency(buyerId: string, idempotencyKey: string) {
    return this.prisma.order.findUnique({ where: { buyerId_idempotencyKey: { buyerId, idempotencyKey } }, include: orderInclude });
  }

  async checkout(command: { buyerId: string; cartId: string; idempotencyKey: string; requestFingerprint: string; orderNumber: string; pickupCodeHash: string; pickupCodeLast4: string; now: Date }) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${command.buyerId}))`;
      const existing = await tx.order.findUnique({ where: { buyerId_idempotencyKey: { buyerId: command.buyerId, idempotencyKey: command.idempotencyKey } }, include: orderInclude });
      if (existing !== null) {
        if (existing.requestFingerprint !== command.requestFingerprint) throw new AppError("IDEMPOTENCY_CONFLICT", 409, "Idempotency key was used for a different request");
        return { order: existing, replayed: true };
      }
      const cart = await tx.cart.findFirst({
        where: { id: command.cartId, userId: command.buyerId, status: "ACTIVE" },
        include: {
          items: { include: { offer: { include: { store: { select: { status: true, deletedAt: true } } } } } },
          store: { select: { buyerCancellationCutoffMinutes: true } },
        },
      });
      if (cart === null || cart.items.length === 0 || cart.storeId === null) throw new AppError("CART_EMPTY", 409, "Active cart is empty");
      const items = [...cart.items].sort((a, b) => a.offerId.localeCompare(b.offerId));
      for (const item of items) {
        const offer = item.offer;
        if (offer.storeId !== cart.storeId || offer.status !== "PUBLISHED" || offer.deletedAt !== null || offer.pickupEndAt <= command.now || offer.store.deletedAt !== null || offer.store.status !== "ACTIVE") {
          throw new AppError("OFFER_OUT_OF_STOCK", 409, "An offer is no longer available");
        }
        const reserved = await tx.offer.updateMany({ where: { id: offer.id, status: "PUBLISHED", deletedAt: null, pickupEndAt: { gt: command.now }, availableQuantity: { gte: item.quantity } }, data: { availableQuantity: { decrement: item.quantity }, reservedQuantity: { increment: item.quantity } } });
        if (reserved.count !== 1) throw new AppError("OFFER_OUT_OF_STOCK", 409, "An offer is out of stock");
        await tx.offer.updateMany({ where: { id: offer.id, status: "PUBLISHED", availableQuantity: 0 }, data: { status: "SOLD_OUT" } });
      }
      const pickupWindowStartAt = new Date(Math.max(...items.map(({ offer }) => offer.pickupStartAt.getTime())));
      const pickupWindowEndAt = new Date(Math.min(...items.map(({ offer }) => offer.pickupEndAt.getTime())));
      if (pickupWindowStartAt >= pickupWindowEndAt) throw new AppError("VALIDATION_ERROR", 409, "Offers do not share a pickup window");
      const pricing = calculateOrderPricing(items.map(({ offer, quantity }) => ({ rescuePriceVnd: offer.rescuePriceVnd, originalPriceVnd: offer.originalPriceVnd, quantity })));
      const order = await tx.order.create({
        data: {
          orderNumber: command.orderNumber,
          buyerId: command.buyerId,
          storeId: cart.storeId,
          idempotencyKey: command.idempotencyKey,
          requestFingerprint: command.requestFingerprint,
          ...pricing,
          pickupCodeHash: command.pickupCodeHash,
          pickupCodeLast4: command.pickupCodeLast4,
          pickupWindowStartAt,
          pickupWindowEndAt,
          buyerCancellationDeadlineAt: buyerCancellationDeadline(pickupWindowStartAt, cart.store?.buyerCancellationCutoffMinutes),
          expiresAt: pickupWindowEndAt,
          items: { create: items.map(({ offer, quantity }) => ({ offerId: offer.id, offerTitleSnapshot: offer.title, unitPriceVnd: offer.rescuePriceVnd, originalPriceVnd: offer.originalPriceVnd, quantity, lineTotalVnd: offer.rescuePriceVnd * quantity })) },
          statusHistory: { create: { toStatus: "PENDING", changedByUserId: command.buyerId } },
        },
        include: orderInclude,
      });
      await tx.cart.update({ where: { id: cart.id }, data: { status: "CONVERTED" } });
      await tx.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: order.id, eventType: "order.created", payload: { orderId: order.id, buyerId: order.buyerId, storeId: order.storeId } } });
      return { order, replayed: false };
    });
  }

  async listForBuyer(buyerId: string, cursor?: string, limit = 20, statuses?: OrderStatus[]) {
    const statusFilter = statuses && statuses.length > 0 ? { status: { in: statuses } } : {};
    let pivot: { id: string; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.order.findFirst({ where: { id: cursor, buyerId, ...statusFilter }, select: { id: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.order.findMany({
      where: {
        buyerId,
        ...statusFilter,
        ...(pivot === null ? {} : { OR: [{ createdAt: { lt: pivot.createdAt } }, { createdAt: pivot.createdAt, id: { lt: pivot.id } }] }),
      },
      include: orderInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }

  getForBuyer(buyerId: string, id: string) {
    return this.prisma.order.findFirst({ where: { id, buyerId }, include: orderInclude });
  }

  getById(id: string) {
    return this.prisma.order.findUnique({ where: { id }, include: orderInclude });
  }

  async listForStore(storeId: string, cursor?: string, limit = 20) {
    let pivot: { id: string; pickupWindowStartAt: Date; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.order.findFirst({ where: { id: cursor, storeId }, select: { id: true, pickupWindowStartAt: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.order.findMany({
      where: {
        storeId,
        ...(pivot === null
          ? {}
          : {
              OR: [
                { pickupWindowStartAt: { gt: pivot.pickupWindowStartAt } },
                { pickupWindowStartAt: pivot.pickupWindowStartAt, createdAt: { gt: pivot.createdAt } },
                { pickupWindowStartAt: pivot.pickupWindowStartAt, createdAt: pivot.createdAt, id: { gt: pivot.id } },
              ],
            }),
      },
      include: orderInclude,
      orderBy: [{ pickupWindowStartAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }

  async transition(input: { orderId: string; from: string[]; to: "CONFIRMED" | "READY_FOR_PICKUP" | "COMPLETED" | "CANCELLED" | "EXPIRED"; actorUserId?: string; reason?: string; now: Date; releaseInventory?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: input.orderId }, include: { items: true } });
      if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      const changed = await tx.order.updateMany({
        where: { id: input.orderId, status: { in: input.from as Array<"PENDING" | "CONFIRMED" | "READY_FOR_PICKUP" | "COMPLETED" | "CANCELLED" | "EXPIRED"> } },
        data: { status: input.to, cancellationReason: input.to === "CANCELLED" ? input.reason : undefined, cancelledAt: input.to === "CANCELLED" ? input.now : undefined, completedAt: input.to === "COMPLETED" ? input.now : undefined },
      });
      if (changed.count !== 1) throw new AppError("VALIDATION_ERROR", 409, "Order state changed or transition is not allowed");
      const sortedItems = [...order.items].sort((a, b) => a.offerId.localeCompare(b.offerId));
      if (input.releaseInventory === true) {
        for (const item of sortedItems) {
          const released = await tx.offer.updateMany({ where: { id: item.offerId, reservedQuantity: { gte: item.quantity } }, data: { reservedQuantity: { decrement: item.quantity }, availableQuantity: { increment: item.quantity } } });
          if (released.count !== 1) throw new AppError("INTERNAL_ERROR", 500, "Inventory release failed");
          await tx.offer.updateMany({ where: { id: item.offerId, status: "SOLD_OUT", deletedAt: null, pickupEndAt: { gt: input.now }, availableQuantity: { gt: 0 } }, data: { status: "PUBLISHED" } });
        }
      } else if (input.to === "COMPLETED") {
        for (const item of sortedItems) {
          await tx.offer.updateMany({ where: { id: item.offerId, reservedQuantity: { gte: item.quantity } }, data: { reservedQuantity: { decrement: item.quantity } } });
        }
      }
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: input.to, changedByUserId: input.actorUserId, reason: input.reason } });
      await tx.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: order.id, eventType: "order.status.updated", payload: { orderId: order.id, storeId: order.storeId, buyerId: order.buyerId, from: order.status, to: input.to } } });
      return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    });
  }

  async replacePickupCode(orderId: string, buyerId: string, hash: string, last4: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const order = await tx.order.findFirst({ where: { id: orderId, buyerId, status: { in: ["PENDING", "CONFIRMED", "READY_FOR_PICKUP"] } } });
      if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      if (order.expiresAt !== null && order.expiresAt <= now) {
        throw new AppError("VALIDATION_ERROR", 409, "Order pickup window has expired");
      }
      const changed = await tx.order.updateMany({
        where: {
          id: order.id,
          buyerId,
          status: { in: ["PENDING", "CONFIRMED", "READY_FOR_PICKUP"] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: { pickupCodeHash: hash, pickupCodeLast4: last4 },
      });
      if (changed.count !== 1) throw new AppError("VALIDATION_ERROR", 409, "Order state changed or has expired");
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, changedByUserId: actorUserId, metadata: { pickupCodeRegenerated: true } } });
      return tx.order.findUniqueOrThrow({ where: { id: order.id } });
    });
  }

}
