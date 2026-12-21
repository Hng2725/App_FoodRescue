export interface OrderView {
  id: string;
  orderNumber: string;
  studentId: string;
  storeId: string;
  status: string;
  subtotalVnd: number;
  discountVnd: number;
  totalVnd: number;
  pickupCodeLast4: string;
  pickupCode?: string;
  pickupWindowStartAt: Date;
  pickupWindowEndAt: Date;
  buyerCancellationDeadlineAt: Date | null;
  createdAt: Date;
}
