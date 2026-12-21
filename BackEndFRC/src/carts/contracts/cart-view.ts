export interface CartItemView {
  offerId: string;
  title: string;
  quantity: number;
  unitPriceVnd: number;
  lineTotalVnd: number;
  availableQuantity: number;
  imageFileId: string | null;
  warnings: string[];
}

export interface CartView {
  id: string | null;
  storeId: string | null;
  storeName: string | null;
  items: CartItemView[];
  previewTotalVnd: number;
  authoritative: false;
}
