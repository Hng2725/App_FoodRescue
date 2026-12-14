import {request} from '../../shared/api/client';
import type {components} from '../../shared/api/generated';

type CatalogSchema = components['schemas'];
export type PublicOffer = CatalogSchema['CatalogOfferDto'];
export type OfferPage = CatalogSchema['CatalogOfferPageDto'];
export type Allergen = CatalogSchema['CatalogAllergenDto'];
export type PublicStore = CatalogSchema['CatalogStoreDto'];
export type StorePage = CatalogSchema['CatalogStorePageDto'];
export type Favorite = CatalogSchema['CatalogFavoriteDto'];
export interface CatalogFilters {
  query?: string;
  city?: string;
  minPriceVnd?: number;
  maxPriceVnd?: number;
  excludeAllergenIds?: string[];
}
export interface DeviceLocation {latitude: number; longitude: number}
export type FavoriteTarget = {offerId: string; storeId?: never} | {storeId: string; offerId?: never};

export function getOffers(filters: CatalogFilters & {
  storeId?: string; cursor?: string; location?: DeviceLocation;
}, signal: AbortSignal) {
  const params = new URLSearchParams({limit: '20'});
  if (filters.query) params.set('query', filters.query);
  if (filters.city) params.set('city', filters.city);
  if (filters.minPriceVnd !== undefined) params.set('minPriceVnd', String(filters.minPriceVnd));
  if (filters.maxPriceVnd !== undefined) params.set('maxPriceVnd', String(filters.maxPriceVnd));
  if (filters.excludeAllergenIds?.length) params.set('excludeAllergenIds', filters.excludeAllergenIds.join(','));
  if (filters.storeId) params.set('storeId', filters.storeId);
  if (filters.cursor) params.set('cursor', filters.cursor);
  if (filters.location) {
    params.set('latitude', String(filters.location.latitude));
    params.set('longitude', String(filters.location.longitude));
    params.set('radiusKm', '5');
  }
  return request<OfferPage>('/offers?' + params.toString(), {signal, auth: false});
}

export const listFavorites = (signal?: AbortSignal) => request<CatalogSchema['CatalogFavoritesDto']>('/me/favorites', {signal});
export const saveFavorite = (target: FavoriteTarget) =>
  request<CatalogSchema['FavoriteIdDto']>('/me/favorites', {method: 'POST', body: target});
export const removeFavorite = (id: string) =>
  request<CatalogSchema['RemovedFavoriteDto']>('/me/favorites/' + encodeURIComponent(id), {method: 'DELETE'});

export const formatPrice = (value: number) => new Intl.NumberFormat('vi-VN').format(value) + ' đ';

export function pickupHours(offer: PublicOffer) {
  const format = new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit'});
  return format.format(new Date(offer.pickupStartAt)) + ' – ' + format.format(new Date(offer.pickupEndAt));
}
