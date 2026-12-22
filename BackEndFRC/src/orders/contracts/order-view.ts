import type { OrderStatus } from "../../generated/prisma/enums";

export interface OrderView {
  id: string;
  orderNumber: string;
  buyerId: string;
  storeId: string;
  status: OrderStatus;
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
