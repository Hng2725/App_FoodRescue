import {request} from '../../shared/api/client';

export interface PublicOffer {
  id: string;
  title: string;
  description?: string | null;
  originalPriceVnd: number;
  rescuePriceVnd: number;
  availableQuantity: number;
  pickupStartAt: string;
  pickupEndAt: string;
  store: {id: string; name: string; city?: string; addressLine?: string};
  images?: {fileId: string}[];
}
export interface OfferPage {items: PublicOffer[]; nextCursor: string | null}

export const getOffers = (filters: {query: string; city?: string; maxPrice?: number; cursor?: string}, signal: AbortSignal) => {
  const params = new URLSearchParams({limit: '20'});
  if (filters.query) params.set('query', filters.query);
  if (filters.city) params.set('city', filters.city);
  if (filters.maxPrice !== undefined) params.set('maxPriceVnd', String(filters.maxPrice));
  if (filters.cursor) params.set('cursor', filters.cursor);
  return request<OfferPage>('/offers?' + params.toString(), {signal, auth: false});
};

export const formatPrice = (value: number) => new Intl.NumberFormat('vi-VN').format(value) + ' đ';

export function pickupHours(offer: PublicOffer) {
  const format = new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit'});
  return format.format(new Date(offer.pickupStartAt)) + ' – ' + format.format(new Date(offer.pickupEndAt));
}
