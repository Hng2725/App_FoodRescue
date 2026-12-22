import {request} from '../../../shared/api/client';
import type {AuthUser} from '../../auth/api/auth-api';

export interface CartItem {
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
  items: CartItem[];
  previewTotalVnd: number;
  authoritative: false;
}

export const cartKey = (userId: string | undefined) => ['cart', userId] as const;

export function canUseBuyerCart(user: AuthUser | null): boolean {
  return Boolean(user && user.status === 'ACTIVE' && user.emailVerifiedAt && user.roles.includes('BUYER'));
}

export const cartApi = {
  get: (signal?: AbortSignal) => request<CartView>('/me/cart', {signal}),
  setItem: (offerId: string, quantity: number) =>
    request<CartView>(`/me/cart/items/${encodeURIComponent(offerId)}`, {method: 'PUT', body: {quantity}}),
  removeItem: (offerId: string) =>
    request<CartView>(`/me/cart/items/${encodeURIComponent(offerId)}`, {method: 'DELETE'}),
  clear: () => request<CartView>('/me/cart', {method: 'DELETE'}),
};

export function cartSignature(cart: CartView | undefined): string {
  if (!cart?.id || cart.items.length === 0) return '';
  const items = [...cart.items]
    .sort((a, b) => a.offerId.localeCompare(b.offerId))
    .map(item => `${item.offerId}:${item.quantity}`)
    .join(',');
  return `${cart.id}|${cart.storeId ?? ''}|${items}`;
}
