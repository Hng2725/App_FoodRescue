import {createApiClient, request} from '../../../shared/api/client';
import {nativeTransport} from '../../../shared/api/native-transport';
import type {components} from '../../../shared/api/generated';
import {env} from '../../../shared/config/env';

type Schema = components['schemas'];
export type AuthUser = Schema['AuthUserDto'];
export type MobileSession = Schema['MobileSessionDto'];

export const authApi = {
  register: (body: Schema['RegisterDto']) =>
    request<Schema['AuthUserResponseDto']>('/auth/register', {method: 'POST', body, auth: false}),
  login: (body: Schema['LoginDto']) =>
    request<MobileSession>('/auth/login', {method: 'POST', body, auth: false}),
  google: (idToken: string) =>
    request<MobileSession>('/auth/google', {method: 'POST', body: {idToken}, auth: false}),
  refresh: (refreshToken: string, signal?: AbortSignal) =>
    request<MobileSession>('/auth/refresh', {method: 'POST', body: {refreshToken}, auth: false, signal}),
  verify: (token: string) =>
    request<Schema['VerifiedEmailDto']>('/auth/email/verify', {method: 'POST', body: {token}, auth: false}),
  forgot: (email: string) =>
    request<Schema['PasswordResetAcceptedDto']>('/auth/password/forgot', {method: 'POST', body: {email}, auth: false}),
  reset: (token: string, newPassword: string) =>
    request<Schema['PasswordResetDto']>('/auth/password/reset', {method: 'POST', body: {token, newPassword}, auth: false}),
  me: () => request<Schema['AuthUserResponseDto']>('/auth/me'),
  logout: (accessToken: string) => createApiClient(env.apiBaseUrl, nativeTransport, {
    accessToken: () => accessToken,
    refresh: async () => undefined,
  })<Schema['LoggedOutDto']>('/auth/logout', {method: 'POST'}),
};
