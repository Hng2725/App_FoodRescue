export interface CartView {
  id: string | null;
  storeId: string | null;
  items: Array<{
    offerId: string;
    title: string;
    quantity: number;
    unitPriceVnd: number;
    lineTotalVnd: number;
    availableQuantity: number;
    warnings: string[];
  }>;
  previewTotalVnd: number;
  authoritative: false;
}
