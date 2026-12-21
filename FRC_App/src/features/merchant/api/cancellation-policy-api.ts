import {request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';

type Schema = components['schemas'];
export type StoreCancellationPolicy = Schema['StoreCancellationPolicyDto'];
export type StoreCancellationPolicies = Schema['StoreCancellationPoliciesDto'];
export const cancellationPoliciesPath = '/me/store-cancellation-policies';

export function updateStoreCancellationPolicy(storeId: string, cutoffMinutes: number, sessionGeneration?: number) {
  return request<StoreCancellationPolicy>(`/stores/${encodeURIComponent(storeId)}/cancellation-policy`, {
    method: 'PUT',
    body: {cutoffMinutes},
    sessionGeneration,
  });
}
