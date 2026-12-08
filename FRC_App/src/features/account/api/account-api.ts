import {request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';
type Schema = components['schemas'];
export type Profile = Schema['ProfileDto'];
export type ProfileResponse = Schema['ProfileResponseDto'];
export const updateProfile = (body: Schema['UpdateMyProfileDto']) =>
  request<ProfileResponse>('/users/me', {method: 'PATCH', body});
