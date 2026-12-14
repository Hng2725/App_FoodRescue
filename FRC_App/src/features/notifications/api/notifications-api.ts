import {request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';

type Schema = components['schemas'];
export type NotificationItem = Schema['NotificationItemDto'];
type NotificationPage = Schema['NotificationPageDto'];
type UnreadCount = Schema['NotificationUnreadCountDto'];
type NotificationUpdate = Schema['NotificationUpdateDto'];
type RegisteredDevice = Schema['RegisteredDeviceDto'];

export const notificationsApi = {
  list: (sessionGeneration: number | undefined, cursor?: string, signal?: AbortSignal) =>
    request<NotificationPage>(`/me/notifications${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
      {sessionGeneration, signal}),
  unreadCount: (sessionGeneration: number | undefined, signal?: AbortSignal) =>
    request<UnreadCount>('/me/notifications/unread-count', {sessionGeneration, signal}),
  markRead: (sessionGeneration: number | undefined, id: string) =>
    request<NotificationUpdate>(`/me/notifications/${encodeURIComponent(id)}/read`, {sessionGeneration, method: 'PATCH'}),
  markAllRead: (sessionGeneration: number | undefined) =>
    request<NotificationUpdate>('/me/notifications/read-all', {sessionGeneration, method: 'PATCH'}),
  registerDevice: (sessionGeneration: number | undefined, body: Schema['DeviceTokenDto']) =>
    request<RegisteredDevice>('/me/devices', {sessionGeneration, method: 'POST', body}),
  unregisterDevice: (sessionGeneration: number | undefined, id: string) =>
    request<NotificationUpdate>(`/me/devices/${encodeURIComponent(id)}`, {sessionGeneration, method: 'DELETE'}),
};
