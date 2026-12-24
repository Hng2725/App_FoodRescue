import {request} from '../../../shared/api/client';

export type MerchantRole = 'OWNER' | 'MANAGER' | 'STAFF';
export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type StoreStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';

export interface MerchantMembershipSummary {
  id: string;
  role: MerchantRole;
  status: 'ACTIVE' | 'REMOVED';
  joinedAt: string;
  storeIds: string[];
}

export interface MerchantRecord {
  id: string;
  legalName: string;
  displayName: string;
  taxCode: string | null;
  contactEmail: string;
  contactPhone: string | null;
  logoFileId: string | null;
  verification: VerificationStatus;
  createdAt: string;
  updatedAt: string;
  membership: MerchantMembershipSummary;
}

export interface BusinessHourInput {
  dayOfWeek: number;
  opensAt?: string;
  closesAt?: string;
  isClosed: boolean;
}

export interface StoreBusinessHour {
  id: string;
  storeId: string;
  dayOfWeek: number;
  opensAt: string | null;
  closesAt: string | null;
  isClosed: boolean;
}

export interface StoreVerificationRecord {
  id: string;
  storeId: string;
  status: VerificationStatus;
  notes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface StoreRecord {
  id: string;
  merchantId: string;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  addressLine: string;
  ward: string | null;
  district: string | null;
  city: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  coverFileId: string | null;
  status: StoreStatus;
  businessHours: StoreBusinessHour[];
  verifications?: StoreVerificationRecord[];
}

export interface StaffMember {
  id: string;
  merchantId: string;
  userId: string;
  role: MerchantRole;
  status: 'ACTIVE' | 'REMOVED';
  joinedAt: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    phone: string | null;
    status: string;
  };
  storeAccess: Array<{membershipId: string; storeId: string}>;
}

export interface MerchantSubscriptionSummary {
  active: boolean;
  planCode: string | null;
  startsAt: string | null;
  endsAt: string | null;
  limits: {branches: number; staff: number; dailyOffers: number};
  usage: {branches: number; staff: number; dailyOffers: number};
}

export interface CreateMerchantInput {
  legalName: string;
  displayName: string;
  contactEmail: string;
  contactPhone?: string;
  taxCode?: string;
  logoFileId?: string;
}

export interface UpsertStoreInput {
  code: string;
  name: string;
  slug: string;
  description?: string;
  phone?: string;
  addressLine: string;
  ward?: string;
  district?: string;
  city: string;
  latitude?: number;
  longitude?: number;
  coverFileId?: string;
  businessHours: BusinessHourInput[];
}

export const merchantKeys = (userId: string) => ({
  all: ['merchants', userId] as const,
  stores: (merchantId: string) => ['merchants', userId, merchantId, 'stores'] as const,
  staff: (merchantId: string) => ['merchants', userId, merchantId, 'staff'] as const,
  subscription: (merchantId: string) => ['merchants', userId, merchantId, 'subscription'] as const,
});

export const merchantApi = {
  listMyMerchants: () => request<{items: MerchantRecord[]}>('/merchants'),
  createMerchant: (body: CreateMerchantInput) =>
    request<Omit<MerchantRecord, 'membership'>>('/merchants', {method: 'POST', body}),
  submitMerchantVerification: (merchantId: string) =>
    request<Omit<MerchantRecord, 'membership'>>(`/merchants/${merchantId}/verifications`, {method: 'POST'}),
  getSubscription: (merchantId: string) =>
    request<MerchantSubscriptionSummary>(`/merchants/${merchantId}/subscription`),
  listStores: (merchantId: string) =>
    request<{items: StoreRecord[]}>(`/merchants/${merchantId}/stores`),
  createStore: (merchantId: string, body: UpsertStoreInput) =>
    request<StoreRecord>(`/merchants/${merchantId}/stores`, {method: 'POST', body}),
  updateStore: (storeId: string, body: UpsertStoreInput) =>
    request<StoreRecord>(`/stores/${storeId}`, {method: 'PATCH', body}),
  submitStoreVerification: (storeId: string) =>
    request<StoreVerificationRecord>(`/stores/${storeId}/verifications`, {method: 'POST'}),
  listStaff: (merchantId: string) =>
    request<{items: StaffMember[]}>(`/merchants/${merchantId}/staff`),
  inviteStaff: (merchantId: string, body: {email: string; role: MerchantRole}) =>
    request<{id: string; email: string; role: MerchantRole; status: string}>(`/merchants/${merchantId}/staff/invitations`, {method: 'POST', body}),
  changeStaffRole: (merchantId: string, membershipId: string, role: MerchantRole) =>
    request<StaffMember>(`/merchants/${merchantId}/staff/${membershipId}/role`, {method: 'PATCH', body: {role}}),
  assignStores: (merchantId: string, membershipId: string, storeIds: string[]) =>
    request<StaffMember>(`/merchants/${merchantId}/staff/${membershipId}/stores`, {method: 'PUT', body: {storeIds}}),
  removeStaff: (merchantId: string, membershipId: string) =>
    request<StaffMember>(`/merchants/${merchantId}/staff/${membershipId}`, {method: 'DELETE'}),
  transferOwnership: (merchantId: string, targetMembershipId: string) =>
    request<{transferred: boolean}>(`/merchants/${merchantId}/staff/transfer-ownership`, {method: 'POST', body: {targetMembershipId}}),
  acceptInvitation: (token: string) =>
    request<{id: string; merchantId: string; role: MerchantRole}>('/staff-invitations/accept', {method: 'POST', body: {token}}),
};
