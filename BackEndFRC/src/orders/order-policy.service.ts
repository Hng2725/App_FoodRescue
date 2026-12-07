import { Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { OrderStatus } from "../generated/prisma/enums";

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["READY_FOR_PICKUP", "CANCELLED", "EXPIRED"],
  READY_FOR_PICKUP: ["COMPLETED", "CANCELLED", "EXPIRED"],
  COMPLETED: [], CANCELLED: [], EXPIRED: [],
};

@Injectable()
export class OrderPolicyService {
  assertTransition(from: OrderStatus, to: OrderStatus) {
    if (!TRANSITIONS[from].includes(to)) throw new AppError("VALIDATION_ERROR", 409, `Order cannot move from ${from} to ${to}`);
  }
  assertStudentCanCancel(now: Date, pickupStartAt: Date, cutoffMinutes: number) {
    const deadline = pickupStartAt.getTime() - cutoffMinutes * 60_000;
    if (now.getTime() > deadline) throw new AppError("FORBIDDEN", 403, "The cancellation cutoff has passed");
  }
}
