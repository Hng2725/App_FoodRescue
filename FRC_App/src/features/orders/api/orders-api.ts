import {request} from '../../../shared/api/client';
import type {BadgeTone} from '../../../shared/ui/components';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'READY_FOR_PICKUP'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type MerchantOrderAction = 'CONFIRM' | 'READY' | 'COMPLETE' | 'CANCEL';

export interface OrderStoreSummary {
  id: string;
  name: string;
  addressLine: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  offerId: string;
  offerTitleSnapshot: string;
  unitPriceVnd: number;
  originalPriceVnd: number;
  quantity: number;
  lineTotalVnd: number;
  createdAt: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  changedByUserId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface OrderReviewSummary {
  id: string;
  rating: number;
  comment: string | null;
  isHidden: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  buyerId: string;
  storeId: string;
  subtotalVnd: number;
  discountVnd: number;
  totalVnd: number;
  status: OrderStatus;
  pickupCodeLast4: string;
  pickupCode?: string;
  pickupWindowStartAt: string;
  pickupWindowEndAt: string;
  buyerCancellationDeadlineAt: string | null;
  expiresAt: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  store: OrderStoreSummary;
  items: OrderItem[];
  statusHistory: OrderStatusHistoryEntry[];
  review: OrderReviewSummary | null;
}

export interface OrderPage {
  items: OrderDetail[];
  nextCursor: string | null;
}

export interface RegeneratedPickupCode {
  pickupCode: string;
  pickupCodeLast4: string;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  READY_FOR_PICKUP: 'Sẵn sàng nhận',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
  EXPIRED: 'Hết hạn nhận',
};

export const ORDER_STATUS_TONES: Record<OrderStatus, BadgeTone> = {
  PENDING: 'warning',
  CONFIRMED: 'primary',
  READY_FOR_PICKUP: 'success',
  COMPLETED: 'success',
  CANCELLED: 'danger',
  EXPIRED: 'muted',
};

export const ordersKeys = {
  list: (userId: string | undefined, filter?: string) =>
    filter ? (['orders', userId, 'list', filter] as const) : (['orders', userId, 'list'] as const),
  detail: (userId: string | undefined, orderId: string) => ['orders', userId, 'detail', orderId] as const,
  storeList: (userId: string | undefined, storeId: string) => ['store-orders', userId, storeId, 'list'] as const,
  storeDetail: (userId: string | undefined, storeId: string, orderId: string) =>
    ['store-orders', userId, storeId, 'detail', orderId] as const,
};

function pageQuery(cursor?: string, limit = 20, statuses?: OrderStatus[]) {
  const params = new URLSearchParams({limit: String(limit)});
  if (cursor) params.set('cursor', cursor);
  if (statuses && statuses.length > 0) params.set('status', statuses.join(','));
  return `?${params.toString()}`;
}

export const ordersApi = {
  placeOrder: (cartId: string, idempotencyKey: string) =>
    request<OrderDetail>('/orders', {
      method: 'POST',
      headers: {'Idempotency-Key': idempotencyKey},
      body: {cartId},
    }),
  listMine: (cursor?: string, signal?: AbortSignal, statuses?: OrderStatus[]) =>
    request<OrderPage>(`/orders${pageQuery(cursor, 20, statuses)}`, {signal}),
  getMine: (orderId: string, signal?: AbortSignal) =>
    request<OrderDetail>(`/orders/${encodeURIComponent(orderId)}`, {signal}),
  cancelMine: (orderId: string, reason?: string) =>
    request<OrderDetail>(`/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: reason?.trim() ? {reason: reason.trim()} : {},
    }),
  regeneratePickupCode: (orderId: string) =>
    request<RegeneratedPickupCode>(`/orders/${encodeURIComponent(orderId)}/pickup-code/regenerate`, {
      method: 'POST',
    }),
  listStore: (storeId: string, cursor?: string, signal?: AbortSignal) =>
    request<OrderPage>(`/stores/${encodeURIComponent(storeId)}/orders${pageQuery(cursor)}`, {signal}),
  getStoreOrder: (storeId: string, orderId: string, signal?: AbortSignal) =>
    request<OrderDetail>(`/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}`, {signal}),
  changeStoreOrderStatus: (
    storeId: string,
    orderId: string,
    body: {action: MerchantOrderAction; pickupCode?: string; reason?: string},
  ) =>
    request<OrderDetail>(
      `/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/status`,
      {method: 'POST', body},
    ),
};

export function formatPickupWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateFmt = new Intl.DateTimeFormat('vi-VN', {day: '2-digit', month: '2-digit', year: 'numeric'});
  const timeFmt = new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit'});
  return `${dateFmt.format(start)} · ${timeFmt.format(start)} – ${timeFmt.format(end)}`;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}
