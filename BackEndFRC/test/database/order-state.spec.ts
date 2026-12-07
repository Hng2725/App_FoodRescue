import { describe, expect, it } from "vitest";
import {
  assertOrderTransition,
  canTransitionOrder,
  OrderTransitionError,
} from "../../src/database/types/order-state";

describe("order state machine", () => {
  it.each([
    ["PENDING", "CONFIRMED"],
    ["PENDING", "CANCELLED"],
    ["PENDING", "EXPIRED"],
    ["CONFIRMED", "READY_FOR_PICKUP"],
    ["CONFIRMED", "CANCELLED"],
    ["READY_FOR_PICKUP", "COMPLETED"],
  ] as const)("allows %s -> %s", (from, to) => {
    expect(canTransitionOrder(from, to)).toBe(true);
    expect(() => assertOrderTransition(from, to)).not.toThrow();
  });

  it.each([
    ["PENDING", "COMPLETED"],
    ["READY_FOR_PICKUP", "PENDING"],
    ["COMPLETED", "CANCELLED"],
    ["CANCELLED", "CONFIRMED"],
    ["EXPIRED", "PENDING"],
  ] as const)("rejects %s -> %s", (from, to) => {
    expect(canTransitionOrder(from, to)).toBe(false);
    expect(() => assertOrderTransition(from, to)).toThrow(OrderTransitionError);
  });
});
