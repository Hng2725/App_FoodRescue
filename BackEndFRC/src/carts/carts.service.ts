import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { CartView } from "./contracts/cart-view";
import { CartRepository } from "./repositories/cart.repository";

type CartRecord = NonNullable<Awaited<ReturnType<CartRepository["getActiveRecord"]>>>;

@Injectable()
export class CartsService {
  constructor(@Inject(CartRepository) private readonly carts: CartRepository) {}

  async getActive(userId: string): Promise<CartView> { return this.toView(await this.carts.getActiveRecord(userId)); }

  async setItem(userId: string, offerId: string, quantity: number): Promise<CartView> {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new AppError("VALIDATION_ERROR", 400, "Quantity must be a positive integer");
    const offer = await this.carts.findOfferForCart(offerId);
    const now = new Date();
    const storeClosed = offer?.store !== undefined && (offer.store.deletedAt !== null || offer.store.status !== "ACTIVE");
    if (offer === null || offer.status !== "PUBLISHED" || offer.pickupEndAt <= now || offer.deletedAt !== null || storeClosed) throw new AppError("NOT_FOUND", 404, "Offer is not available");
    const current = await this.carts.getActiveRecord(userId);
    if (current !== null && current.storeId !== null && current.storeId !== offer.storeId) throw new AppError("CART_STORE_CONFLICT", 409, "Clear the cart before choosing another store");
    return this.toView(await this.carts.setItem(userId, offerId, offer.storeId, quantity));
  }

  async removeItem(userId: string, offerId: string) { return this.toView(await this.carts.removeItem(userId, offerId)); }
  async clear(userId: string) { return this.toView(await this.carts.clear(userId)); }

  private toView(cart: CartRecord | null): CartView {
    if (cart === null) return { id: null, storeId: null, storeName: null, items: [], previewTotalVnd: 0, authoritative: false };
    const now = new Date();
    const items = cart.items.map(({ offer, quantity }) => {
      const warnings: string[] = [];
      const storeUnavailable = offer.store !== undefined && ("status" in offer.store ? (offer.store.status !== "ACTIVE" || offer.store.deletedAt !== null) : false);
      if (offer.deletedAt !== null || offer.status !== "PUBLISHED" || offer.pickupEndAt <= now || storeUnavailable) warnings.push("UNAVAILABLE");
      if (quantity > offer.availableQuantity) warnings.push("INSUFFICIENT_STOCK");
      return {
        offerId: offer.id,
        title: offer.title,
        quantity,
        unitPriceVnd: offer.rescuePriceVnd,
        lineTotalVnd: offer.rescuePriceVnd * quantity,
        availableQuantity: offer.availableQuantity,
        imageFileId: offer.images?.[0]?.fileId ?? null,
        warnings,
      };
    });
    const storeName = cart.store?.name ?? cart.items[0]?.offer.store.name ?? null;
    return { id: cart.id, storeId: cart.storeId, storeName, items, previewTotalVnd: items.reduce((sum, item) => sum + item.lineTotalVnd, 0), authoritative: false };
  }
}
