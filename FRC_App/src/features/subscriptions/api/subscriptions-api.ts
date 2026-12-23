import {request} from '../../../shared/api/client';

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceVnd: number;
  durationDays: number;
  branchLimit: number;
  staffLimit?: number;
  offerLimitPerDay: number;
  isActive: boolean;
}

export interface MerchantEntitlements {
  active: boolean;
  subscriptionId: string | null;
  planCode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  limits: {branches: number; staff: number; dailyOffers: number};
  usage: {branches: number; staff: number; dailyOffers: number};
}

export interface SubscriptionPaymentRecord {
  id: string;
  merchantId: string;
  planId: string;
  subscriptionId: string | null;
  amountVnd: number;
  provider: string;
  transactionRef: string | null;
  proofFileId: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  merchant?: {id: string; displayName: string; legalName: string};
  plan?: SubscriptionPlan;
  proofFile?: {id: string; originalName: string; mimeType: string; category: string} | null;
}

export interface SubmitPaymentInput {
  planId: string;
  amountVnd: number;
  provider: string;
  transactionRef?: string;
  proofFileId: string;
}

export interface CreatePlanInput {
  code: string;
  name: string;
  priceVnd: number;
  durationDays: number;
  branchLimit: number;
  staffLimit?: number;
  offerLimitPerDay: number;
  isActive?: boolean;
}

export const subscriptionKeys = {
  plans: ['subscription-plans'] as const,
  merchant: (userId: string, merchantId: string) =>
    ['merchants', userId, merchantId, 'subscription'] as const,
  merchantPayments: (userId: string, merchantId: string) =>
    ['merchants', userId, merchantId, 'subscription-payments'] as const,
  adminPayments: (userId: string) => ['admin', userId, 'subscription-payments'] as const,
};

export const subscriptionsApi = {
  listPlans: () => request<{items: SubscriptionPlan[]}>('/subscription-plans', {auth: false}),
  getMerchantSubscription: (merchantId: string) =>
    request<MerchantEntitlements>(`/merchants/${merchantId}/subscription`),
  listMerchantPayments: (merchantId: string) =>
    request<{items: SubscriptionPaymentRecord[]}>(`/merchants/${merchantId}/subscription-payments`),
  submitPayment: (merchantId: string, body: SubmitPaymentInput) =>
    request<SubscriptionPaymentRecord>(`/merchants/${merchantId}/subscription-payments`, {
      method: 'POST',
      body,
    }),
  listPendingPayments: () =>
    request<{items: SubscriptionPaymentRecord[]}>('/admin/subscription-payments'),
  reviewPayment: (
    paymentId: string,
    body: {decision: 'APPROVED' | 'REJECTED'; rejectionReason?: string},
  ) =>
    request<{paymentId: string; status: 'APPROVED' | 'REJECTED'}>(
      `/admin/subscription-payments/${paymentId}/review`,
      {method: 'POST', body},
    ),
  createPlan: (body: CreatePlanInput) =>
    request<SubscriptionPlan>('/admin/subscription-plans', {method: 'POST', body}),
};

