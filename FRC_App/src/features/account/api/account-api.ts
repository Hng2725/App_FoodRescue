import {assertApiSession, currentApiSession, request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';

type Schema = components['schemas'];
export type Profile = Schema['ProfileDto'];
export type ProfileResponse = Schema['ProfileResponseDto'];
const profileKey = (userId?: string) => ['account', userId] as const;

export function useProfile(userId?: string) {
  return useApiResource<ProfileResponse>(profileKey(userId), '/users/me', {enabled: Boolean(userId)});
}

export async function updateProfile(userId: string, body: Schema['UpdateMyProfileDto'], owner = currentApiSession()) {
  const result = await request<ProfileResponse>('/users/me', {method: 'PATCH', body, sessionGeneration: owner});
  await queryClient.cancelQueries({queryKey: profileKey(userId), exact: true});
  assertApiSession(owner);
  useSession.getState().updateUser(result.user);
  queryClient.setQueryData(profileKey(userId), result);
}
