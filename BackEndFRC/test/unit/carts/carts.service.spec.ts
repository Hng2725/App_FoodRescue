import { describe, expect, it, vi } from "vitest";
import { CartsService } from "../../../src/carts/carts.service";

describe("CartsService", () => {
  it("rejects non-positive quantities", async () => {
    const service = new CartsService({} as never);
    await expect(service.setItem("student", "offer", 0)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("does not silently replace a cart from another store", async () => {
    const repository = { findOfferForCart: vi.fn().mockResolvedValue({ id: "offer", storeId: "store-b", status: "PUBLISHED", deletedAt: null, availableQuantity: 2, pickupEndAt: new Date(Date.now() + 1000) }), getActiveRecord: vi.fn().mockResolvedValue({ id: "cart", storeId: "store-a", items: [{ id: "item" }] }) };
    const service = new CartsService(repository as never);
    await expect(service.setItem("student", "offer", 1)).rejects.toMatchObject({ code: "CART_STORE_CONFLICT" });
  });
});
