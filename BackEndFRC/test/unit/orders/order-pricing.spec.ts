import { describe, expect, it } from "vitest";
import { calculateOrderPricing } from "../../../src/orders/order-pricing";

describe("order pricing", () => {
  it("uses current server prices and integer VND totals", () => {
    expect(calculateOrderPricing([
      { rescuePriceVnd: 12000, originalPriceVnd: 30000, quantity: 2 },
      { rescuePriceVnd: 5000, originalPriceVnd: 10000, quantity: 1 },
    ])).toEqual({ subtotalVnd: 70000, discountVnd: 41000, totalVnd: 29000 });
  });
});
