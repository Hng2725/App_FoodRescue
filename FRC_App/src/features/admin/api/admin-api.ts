import {request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';

type Schema = components['schemas'];
export type AdminDashboard = Schema['AdminDashboardDto'];
export type AdminUser = Schema['AdminUserDto'];
export type AdminUsers = Schema['AdminUsersDto'];
export type AdminSetting = Schema['AdminSettingDto'];
export type AdminAuditLog = Schema['AdminAuditLogDto'] & {
  actorName?: string | null;
  actorEmail?: string | null;
  merchantName?: string | null;
  storeName?: string | null;
};
export type AdminSettings = Schema['AdminSettingsDto'];
export type UserAction = Schema['ModerateResourceDto']['action'];

export const adminDashboardPath = '/admin/dashboard';
export const adminSettingsPath = '/admin/settings';

export const adminKeys = (userId: string) => ({
  dashboard: ['admin', userId, 'dashboard'] as const,
  users: ['admin', userId, 'users'] as const,
  settings: ['admin', userId, 'settings'] as const,
  audit: ['admin', userId, 'audit'] as const,
});

function cursorQuery(cursor?: string) {
  return cursor === undefined ? '' : `?cursor=${encodeURIComponent(cursor)}`;
}

export const adminApi = {
  users: (cursor?: string, signal?: AbortSignal) =>
    request<AdminUsers>(`/admin/users${cursorQuery(cursor)}`, {signal}),
  changeUserStatus: (id: string, body: Schema['ModerateResourceDto']) =>
    request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/status`, {method: 'PATCH', body}),
  updateSetting: (key: AdminSetting['key'], value: number) =>
    request<AdminSetting>(`${adminSettingsPath}/${encodeURIComponent(key)}`, {method: 'PUT', body: {value}}),
  audit: (cursor?: string, signal?: AbortSignal) =>
    request<Schema['AdminAuditLogsDto']>(`/admin/audit-logs${cursorQuery(cursor)}`, {signal}),
};
