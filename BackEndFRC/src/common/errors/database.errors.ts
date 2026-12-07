export class InvalidInventoryQuantityError extends Error {
  constructor(readonly quantity: number) {
    super(`Inventory quantity must be a positive integer; received ${quantity}`);
    this.name = "InvalidInventoryQuantityError";
  }
}

export class OfferUnavailableError extends Error {
  constructor(readonly offerId: string) {
    super(`Offer ${offerId} is unavailable or does not have enough stock`);
    this.name = "OfferUnavailableError";
  }
}

export class InventoryReleaseError extends Error {
  constructor(readonly offerId: string) {
    super(`Reserved stock for offer ${offerId} cannot be released`);
    this.name = "InventoryReleaseError";
  }
}
