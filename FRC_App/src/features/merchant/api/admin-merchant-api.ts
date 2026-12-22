import {request} from '../../../shared/api/client';
import type {MerchantRecord, StoreRecord, VerificationStatus} from './merchant-api';
import type {OfferStatus} from './offers-api';

export interface StoreVerificationQueueItem {
  id: string;
  storeId: string;
  status: VerificationStatus;
  notes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  store: {
    id: string;
    merchantId: string;
    code: string;
    name: string;
    addressLine: string;
    city: string;
    coverFileId: string | null;
    status: string;
  };
}

export interface AdminStoreItem extends Omit<StoreRecord, 'businessHours' | 'verifications'> {
  merchant?: {id: string; displayName: string};
}

export interface AdminOfferItem {
  id: string;
  storeId: string;
  title: string;
  originalPriceVnd: number;
  rescuePriceVnd: number;
  availableQuantity: number;
  initialQuantity: number;
  status: OfferStatus;
  pickupStartAt: string;
  pickupEndAt: string;
  createdAt: string;
  store?: {
    id: string;
    name: string;
    merchantId: string;
    status: string;
    merchant?: {id: string; displayName: string};
  };
}

export const adminMerchantKeys = (userId: string) => ({
  storeQueue: ['admin', userId, 'store-verifications'] as const,
  merchants: ['admin', userId, 'merchants'] as const,
  stores: ['admin', userId, 'stores'] as const,
  offers: (status?: string) => ['admin', userId, 'offers', status ?? 'ALL'] as const,
});

export const adminMerchantApi = {
  listStoreVerifications: () =>
    request<{items: StoreVerificationQueueItem[]}>('/admin/store-verifications'),
  reviewStoreVerification: (
    id: string,
    body: {decision: 'APPROVED' | 'REJECTED'; rejectionReason?: string},
  ) =>
    request<StoreVerificationQueueItem>(`/admin/store-verifications/${id}/review`, {
      method: 'POST',
      body,
    }),
  listMerchants: () =>
    request<{items: Array<Omit<MerchantRecord, 'membership'>>}>('/admin/merchants'),
  listStores: () => request<{items: AdminStoreItem[]}>('/admin/stores'),
  listOffers: (params: {cursor?: string; limit?: number; status?: OfferStatus; storeId?: string} = {}) => {
    const query = new URLSearchParams();
    query.set('limit', String(params.limit ?? 20));
    if (params.cursor) query.set('cursor', params.cursor);
    if (params.status) query.set('status', params.status);
    if (params.storeId) query.set('storeId', params.storeId);
    return request<{items: AdminOfferItem[]; nextCursor: string | null}>(
      `/admin/offers?${query.toString()}`,
    );
  },
  moderateStore: (id: string, body: {action: 'SUSPEND' | 'REACTIVATE'; reason?: string}) =>
    request<AdminStoreItem>(`/admin/stores/${id}/status`, {method: 'PATCH', body}),
  moderateOffer: (id: string, body: {action: 'SUSPEND' | 'REACTIVATE'; reason?: string}) =>
    request<AdminOfferItem>(`/admin/offers/${id}/status`, {method: 'PATCH', body}),
};

