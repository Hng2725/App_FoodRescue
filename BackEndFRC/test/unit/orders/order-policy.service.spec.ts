import { describe, expect, it } from "vitest";
import { OrderPolicyService } from "../../../src/orders/order-policy.service";

describe("OrderPolicyService", () => {
  const policy = new OrderPolicyService();
  it("allows only declared forward transitions", () => {
    expect(() => policy.assertTransition("PENDING", "CONFIRMED")).not.toThrow();
    expect(() => policy.assertTransition("CONFIRMED", "READY_FOR_PICKUP")).not.toThrow();
    expect(() => policy.assertTransition("READY_FOR_PICKUP", "COMPLETED")).not.toThrow();
    expect(() => policy.assertTransition("COMPLETED", "CANCELLED")).toThrow();
  });
  it("uses the exact student cancellation cutoff boundary", () => {
    const pickup = new Date("2026-10-27T10:00:00Z");
    expect(() => policy.assertStudentCanCancel(new Date("2026-10-27T09:30:00Z"), pickup, 30)).not.toThrow();
    expect(() => policy.assertStudentCanCancel(new Date("2026-10-27T09:30:00.001Z"), pickup, 30)).toThrow();
  });
});
