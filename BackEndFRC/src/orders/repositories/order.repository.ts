import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { buyerCancellationDeadline } from "../../common/settings/buyer-cancellation";
import { PrismaService } from "../../database/prisma.service";
import { calculateOrderPricing } from "../order-pricing";

const orderInclude = { items: true, statusHistory: { orderBy: { createdAt: "asc" as const } }, store: { select: { id: true, name: true, addressLine: true } } };

@Injectable()
export class OrderRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findByIdempotency(studentId: string, idempotencyKey: string) {
    return this.prisma.order.findUnique({ where: { studentId_idempotencyKey: { studentId, idempotencyKey } }, include: orderInclude });
  }

  async checkout(command: { studentId: string; cartId: string; idempotencyKey: string; requestFingerprint: string; orderNumber: string; pickupCodeHash: string; pickupCodeLast4: string; now: Date }) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${command.studentId}))`;
      const existing = await tx.order.findUnique({ where: { studentId_idempotencyKey: { studentId: command.studentId, idempotencyKey: command.idempotencyKey } }, include: orderInclude });
      if (existing !== null) {
        if (existing.requestFingerprint !== command.requestFingerprint) throw new AppError("IDEMPOTENCY_CONFLICT", 409, "Idempotency key was used for a different request");
        return { order: existing, replayed: true };
      }
      const cart = await tx.cart.findFirst({
        where: { id: command.cartId, userId: command.studentId, status: "ACTIVE" },
        include: { items: { include: { offer: true } }, store: { select: { buyerCancellationCutoffMinutes: true } } },
      });
      if (cart === null || cart.items.length === 0 || cart.storeId === null) throw new AppError("CART_EMPTY", 409, "Active cart is empty");
      const items = [...cart.items].sort((a, b) => a.offerId.localeCompare(b.offerId));
      for (const item of items) {
        const offer = item.offer;
        if (offer.storeId !== cart.storeId || offer.status !== "PUBLISHED" || offer.deletedAt !== null || offer.pickupEndAt <= command.now) throw new AppError("OFFER_OUT_OF_STOCK", 409, "An offer is no longer available");
        const reserved = await tx.offer.updateMany({ where: { id: offer.id, status: "PUBLISHED", deletedAt: null, pickupEndAt: { gt: command.now }, availableQuantity: { gte: item.quantity } }, data: { availableQuantity: { decrement: item.quantity }, reservedQuantity: { increment: item.quantity } } });
        if (reserved.count !== 1) throw new AppError("OFFER_OUT_OF_STOCK", 409, "An offer is out of stock");
      }
      const pickupWindowStartAt = new Date(Math.max(...items.map(({ offer }) => offer.pickupStartAt.getTime())));
      const pickupWindowEndAt = new Date(Math.min(...items.map(({ offer }) => offer.pickupEndAt.getTime())));
      if (pickupWindowStartAt >= pickupWindowEndAt) throw new AppError("VALIDATION_ERROR", 409, "Offers do not share a pickup window");
      const pricing = calculateOrderPricing(items.map(({ offer, quantity }) => ({ rescuePriceVnd: offer.rescuePriceVnd, originalPriceVnd: offer.originalPriceVnd, quantity })));
      const order = await tx.order.create({
        data: {
          orderNumber: command.orderNumber,
          studentId: command.studentId,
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
          statusHistory: { create: { toStatus: "PENDING", changedByUserId: command.studentId } },
        },
        include: orderInclude,
      });
      await tx.cart.update({ where: { id: cart.id }, data: { status: "CONVERTED" } });
      await tx.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: order.id, eventType: "order.created", payload: { orderId: order.id, studentId: order.studentId, storeId: order.storeId } } });
      return { order, replayed: false };
    });
  }

  listForStudent(studentId: string) { return this.prisma.order.findMany({ where: { studentId }, include: orderInclude, orderBy: { createdAt: "desc" } }); }
  getForStudent(studentId: string, id: string) { return this.prisma.order.findFirst({ where: { id, studentId }, include: orderInclude }); }

  getById(id: string) { return this.prisma.order.findUnique({ where: { id }, include: orderInclude }); }

  listForStore(storeId: string) { return this.prisma.order.findMany({ where: { storeId }, include: orderInclude, orderBy: [{ pickupWindowStartAt: "asc" }, { createdAt: "asc" }] }); }

  async transition(input: { orderId: string; from: string[]; to: "CONFIRMED" | "READY_FOR_PICKUP" | "COMPLETED" | "CANCELLED" | "EXPIRED"; actorUserId?: string; reason?: string; now: Date; releaseInventory?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: input.orderId }, include: { items: true } });
      if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      const changed = await tx.order.updateMany({
        where: { id: input.orderId, status: { in: input.from as Array<"PENDING" | "CONFIRMED" | "READY_FOR_PICKUP" | "COMPLETED" | "CANCELLED" | "EXPIRED"> } },
        data: { status: input.to, cancellationReason: input.to === "CANCELLED" ? input.reason : undefined, cancelledAt: input.to === "CANCELLED" ? input.now : undefined, completedAt: input.to === "COMPLETED" ? input.now : undefined },
      });
      if (changed.count !== 1) throw new AppError("VALIDATION_ERROR", 409, "Order state changed or transition is not allowed");
      if (input.releaseInventory === true) {
        for (const item of order.items) {
          const released = await tx.offer.updateMany({ where: { id: item.offerId, reservedQuantity: { gte: item.quantity } }, data: { reservedQuantity: { decrement: item.quantity }, availableQuantity: { increment: item.quantity } } });
          if (released.count !== 1) throw new AppError("INTERNAL_ERROR", 500, "Inventory release failed");
        }
      }
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: input.to, changedByUserId: input.actorUserId, reason: input.reason } });
      await tx.outboxEvent.create({ data: { aggregateType: "Order", aggregateId: order.id, eventType: "order.status.updated", payload: { orderId: order.id, storeId: order.storeId, studentId: order.studentId, from: order.status, to: input.to } } });
      return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    });
  }

  async replacePickupCode(orderId: string, studentId: string, hash: string, last4: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, studentId, status: { in: ["PENDING", "CONFIRMED", "READY_FOR_PICKUP"] } } });
      if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      const updated = await tx.order.update({ where: { id: order.id }, data: { pickupCodeHash: hash, pickupCodeLast4: last4 } });
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, changedByUserId: actorUserId, metadata: { pickupCodeRegenerated: true } } });
      return updated;
    });
  }

}
