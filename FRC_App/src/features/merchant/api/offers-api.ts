import {request} from '../../../shared/api/client';

export type OfferStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'SOLD_OUT'
  | 'ENDED'
  | 'CANCELLED'
  | 'HIDDEN';

export interface AllergenOption {
  id: string;
  name: string;
}

export interface ManagedOffer {
  id: string;
  storeId: string;
  title: string;
  description: string | null;
  originalPriceVnd: number;
  rescuePriceVnd: number;
  initialQuantity: number;
  availableQuantity: number;
  status: OfferStatus;
  publishAt: string | null;
  pickupStartAt: string;
  pickupEndAt: string;
  createdAt: string;
  updatedAt: string;
  images: Array<{fileId: string; sortOrder: number; file?: {id: string; originalName: string}}>;
  allergens: Array<{allergenId: string; allergen: AllergenOption}>;
}

export interface UpsertOfferInput {
  title: string;
  description?: string;
  originalPriceVnd: number;
  rescuePriceVnd: number;
  initialQuantity: number;
  pickupStartAt: string;
  pickupEndAt: string;
  imageFileIds: string[];
  allergenIds: string[];
}

export const merchantOfferKeys = (userId: string, merchantId: string, storeId: string) => ({
  all: ['merchants', userId, merchantId, 'stores', storeId, 'offers'] as const,
  allergens: ['offers', 'allergens'] as const,
});

export const merchantOffersApi = {
  listAllergens: () => request<{items: AllergenOption[]}>('/offers/allergens', {auth: false}),
  listBranchOffers: (merchantId: string, storeId: string, cursor?: string, limit = 20) => {
    const query = new URLSearchParams({limit: String(limit)});
    if (cursor) query.set('cursor', cursor);
    return request<{items: ManagedOffer[]; nextCursor: string | null}>(
      `/merchants/${merchantId}/stores/${storeId}/offers?${query.toString()}`,
    );
  },
  createOffer: (merchantId: string, storeId: string, body: UpsertOfferInput) =>
    request<ManagedOffer>(`/merchants/${merchantId}/stores/${storeId}/offers`, {
      method: 'POST',
      body,
    }),
  updateOffer: (merchantId: string, storeId: string, offerId: string, body: Partial<UpsertOfferInput>) =>
    request<ManagedOffer>(`/merchants/${merchantId}/stores/${storeId}/offers/${offerId}`, {
      method: 'PATCH',
      body,
    }),
  publishOffer: (merchantId: string, storeId: string, offerId: string) =>
    request<ManagedOffer>(`/merchants/${merchantId}/stores/${storeId}/offers/${offerId}/publish`, {
      method: 'POST',
    }),
  cancelOffer: (merchantId: string, storeId: string, offerId: string) =>
    request<ManagedOffer>(`/merchants/${merchantId}/stores/${storeId}/offers/${offerId}`, {
      method: 'DELETE',
    }),
};
