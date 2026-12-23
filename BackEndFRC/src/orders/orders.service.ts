import { Inject, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { AppError } from "../common/errors/app-error";
import { buyerCancellationDeadline } from "../common/settings/buyer-cancellation";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { AccessPolicyService } from "../access/access-policy.service";
import type { OrderStatus } from "../generated/prisma/enums";
import { OrderNumberService } from "./order-number.service";
import { OrderPolicyService } from "./order-policy.service";
import { PickupCodeService } from "./pickup-code.service";
import { OrderRepository } from "./repositories/order.repository";

@Injectable()
export class OrdersService {
  constructor(
    @Inject(OrderRepository) private readonly orders: OrderRepository,
    @Inject(OrderNumberService) private readonly numbers: OrderNumberService,
    @Inject(PickupCodeService) private readonly pickupCodes: PickupCodeService,
    @Inject(AccessPolicyService) private readonly access: AccessPolicyService,
    @Inject(OrderPolicyService) private readonly policy: OrderPolicyService,
  ) {}

  async placeOrder(principal: AuthenticatedPrincipal, cartId: string, idempotencyKey?: string) {
    if (idempotencyKey === undefined || idempotencyKey.trim() === "" || idempotencyKey.length > 100) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", 400, "A valid Idempotency-Key header is required");
    const requestFingerprint = createHash("sha256").update(JSON.stringify({ cartId })).digest("hex");
    const prior = await this.orders.findByIdempotency(principal.userId, idempotencyKey);
    if (prior !== null) {
      if (prior.requestFingerprint !== requestFingerprint) throw new AppError("IDEMPOTENCY_CONFLICT", 409, "Idempotency key was used for a different request");
      return this.safe(prior);
    }
    const code = await this.pickupCodes.generate();
    const result = await this.orders.checkout({ buyerId: principal.userId, cartId, idempotencyKey, requestFingerprint, orderNumber: this.numbers.generate(), pickupCodeHash: code.hash, pickupCodeLast4: code.last4, now: new Date() });
    const order = this.safe(result.order);
    return result.replayed ? order : { ...order, pickupCode: code.raw };
  }

  async list(buyerId: string, cursor?: string, limit = 20, statuses?: OrderStatus[]) {
    const page = await this.orders.listForBuyer(buyerId, cursor, limit, statuses);
    return { items: page.items.map((item) => this.safe(item)), nextCursor: page.nextCursor };
  }

  async get(buyerId: string, orderId: string) {
    const order = await this.orders.getForBuyer(buyerId, orderId);
    if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return this.safe(order);
  }

  async cancelByBuyer(buyerId: string, orderId: string, reason?: string) {
    const order = await this.orders.getForBuyer(buyerId, orderId);
    if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    this.policy.assertTransition(order.status, "CANCELLED");
    const now = new Date();
    const deadline = order.buyerCancellationDeadlineAt ?? buyerCancellationDeadline(order.pickupWindowStartAt, null);
    this.policy.assertBuyerCanCancel(now, deadline);
    return this.safe(await this.orders.transition({ orderId, from: [order.status], to: "CANCELLED", actorUserId: buyerId, reason: reason?.trim() || "Cancelled by buyer", now, releaseInventory: true }));
  }

  async regeneratePickupCode(buyerId: string, orderId: string) {
    const code = await this.pickupCodes.generate();
    await this.orders.replacePickupCode(orderId, buyerId, code.hash, code.last4, buyerId);
    return { pickupCode: code.raw, pickupCodeLast4: code.last4 };
  }

  async listStoreOrders(userId: string, storeId: string, cursor?: string, limit = 20) {
    await this.access.requireStoreAccess(userId, storeId, "STAFF");
    const page = await this.orders.listForStore(storeId, cursor, limit);
    return { items: page.items.map((order) => this.safe(order)), nextCursor: page.nextCursor };
  }

  async getStoreOrder(userId: string, storeId: string, orderId: string) {
    await this.access.requireStoreAccess(userId, storeId, "STAFF");
    const order = await this.orders.getById(orderId);
    if (order === null || order.storeId !== storeId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    return this.safe(order);
  }

  async changeByMerchant(userId: string, storeId: string, orderId: string, input: { action: "CONFIRM" | "READY" | "COMPLETE" | "CANCEL"; pickupCode?: string; reason?: string }) {
    await this.access.requireStoreAccess(userId, storeId, "STAFF");
    const order = await this.orders.getById(orderId);
    if (order === null || order.storeId !== storeId) throw new AppError("NOT_FOUND", 404, "Resource not found");
    const now = new Date();
    if (order.expiresAt !== null && order.expiresAt <= now) {
      throw new AppError("VALIDATION_ERROR", 409, "Order pickup window has expired");
    }
    const target = ({ CONFIRM: "CONFIRMED", READY: "READY_FOR_PICKUP", COMPLETE: "COMPLETED", CANCEL: "CANCELLED" } as const)[input.action];
    this.policy.assertTransition(order.status, target);
    if (input.action === "COMPLETE") {
      if (input.pickupCode === undefined || !await this.pickupCodes.verify(order.pickupCodeHash, input.pickupCode)) throw new AppError("FORBIDDEN", 403, "Pickup code is invalid");
    }
    if (input.action === "CANCEL" && !input.reason?.trim()) throw new AppError("VALIDATION_ERROR", 400, "Cancellation reason is required");
    return this.safe(await this.orders.transition({ orderId, from: [order.status], to: target, actorUserId: userId, reason: input.reason?.trim(), now, releaseInventory: target === "CANCELLED" }));
  }

  async expireOrder(orderId: string, now = new Date()) {
    const order = await this.orders.getById(orderId);
    if (order === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
    if (order.expiresAt === null || order.expiresAt > now) throw new AppError("VALIDATION_ERROR", 409, "Order is not expired");
    this.policy.assertTransition(order.status, "EXPIRED");
    return this.safe(await this.orders.transition({ orderId, from: [order.status], to: "EXPIRED", reason: "Pickup window expired", now, releaseInventory: true }));
  }

  private safe<T extends { pickupCodeHash: string; idempotencyKey?: string; requestFingerprint?: string }>(
    order: T,
  ): Omit<T, "pickupCodeHash" | "idempotencyKey" | "requestFingerprint"> {
    return Object.fromEntries(
      Object.entries(order).filter(([key]) => key !== "pickupCodeHash" && key !== "idempotencyKey" && key !== "requestFingerprint"),
    ) as Omit<T, "pickupCodeHash" | "idempotencyKey" | "requestFingerprint">;
  }
}
