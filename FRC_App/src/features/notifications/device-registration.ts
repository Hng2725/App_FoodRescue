import {Platform} from 'react-native';
import {ACCESSIBLE, getGenericPassword, resetGenericPassword, setGenericPassword} from 'react-native-keychain';
import {assertApiSession, createApiClient} from '../../shared/api/client';
import {ApiError, isRecord} from '../../shared/api/envelope';
import {nativeTransport} from '../../shared/api/native-transport';
import {env} from '../../shared/config/env';
import {notificationsApi} from './api/notifications-api';
import {configuredMessaging, notificationPermission, type ConfiguredMessaging} from './firebase-messaging';

const service = 'com.frc.mobile.notifications';
let queue = Promise.resolve<unknown>(undefined);
let registeringUser: string | undefined;

interface RegisteredDevice {
  userId: string;
  id: string;
  token: string;
}

function enqueue<T>(task: () => Promise<T>) {
  const operation = queue.then(task);
  queue = operation.catch(() => undefined);
  return operation;
}

async function readDevice(): Promise<RegisteredDevice | undefined> {
  const credentials = await getGenericPassword({service});
  if (!credentials) return undefined;
  const value: unknown = JSON.parse(credentials.password);
  if (isRecord(value) && typeof value.userId === 'string' && typeof value.id === 'string' && typeof value.token === 'string') {
    return {userId: value.userId, id: value.id, token: value.token};
  }
  return undefined;
}

async function saveDevice(device: RegisteredDevice) {
  const saved = await setGenericPassword('notification-device', JSON.stringify(device), {service, accessible: ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
  if (!saved) throw new Error('Secure device storage is unavailable');
}

async function deleteDevice(id: string, remove: (id: string) => Promise<unknown>) {
  try {
    await remove(id);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
}

async function nativeReset(firebase: ConfiguredMessaging) {
  await firebase.sdk.setAutoInitEnabled(firebase.messaging, false).catch(() => undefined);
  await firebase.sdk.deleteToken(firebase.messaging);
}

async function syncToken(firebase: ConfiguredMessaging, userId: string, session: number | undefined, previous?: RegisteredDevice, refreshedToken?: string) {
  const {sdk, messaging} = firebase;
  if (Platform.OS === 'ios' && !messaging.isDeviceRegisteredForRemoteMessages) {
    await sdk.registerDeviceForRemoteMessages(messaging);
  }
  const token = refreshedToken ?? await sdk.getToken(messaging);
  assertApiSession(session);
  if (previous?.userId === userId && previous.token === token) return;

  registeringUser = userId;
  try {
    const {id} = await notificationsApi.registerDevice(session, {token, platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID'});
    try {
      await saveDevice({userId, id, token});
    } catch (error) {
      await deleteDevice(id, deviceId => notificationsApi.unregisterDevice(session, deviceId)).catch(() => undefined);
      throw error;
    }
    if (previous?.userId === userId && previous.id !== id) {
      await deleteDevice(previous.id, deviceId => notificationsApi.unregisterDevice(session, deviceId)).catch(() => undefined);
    }
  } finally {
    registeringUser = undefined;
  }
}

export async function notificationDeviceEnabled(userId: string) {
  const firebase = configuredMessaging();
  return Boolean(firebase && (await readDevice())?.userId === userId && await notificationPermission(firebase, false));
}

export function setNotificationDeviceEnabled(userId: string, session: number | undefined, enabled: boolean) {
  return enqueue(async () => {
    const firebase = configuredMessaging();
    if (!firebase) return false;
    assertApiSession(session);
    const previous = await readDevice();
    if (enabled) {
      if (!await notificationPermission(firebase, true)) return false;
      assertApiSession(session);
      await syncToken(firebase, userId, session, previous);
      await firebase.sdk.setAutoInitEnabled(firebase.messaging, true);
      return true;
    }
    if (previous?.userId !== userId) return false;
    await deleteDevice(previous.id, id => notificationsApi.unregisterDevice(session, id));
    await resetGenericPassword({service});
    await nativeReset(firebase).catch(() => undefined);
    return false;
  });
}

export async function unregisterNotificationDevice(
  userId?: string,
  accessToken?: string,
  refreshAccessToken?: (signal: AbortSignal) => Promise<string | undefined>,
) {
  if (!userId || !configuredMessaging()) return;
  const mayHavePendingRegistration = registeringUser === userId;
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>(resolve => {
    timer = setTimeout(() => {abort.abort(); resolve();}, 2_000);
  });
  const operation = enqueue(async () => {
    const firebase = configuredMessaging();
    if (!firebase) return;
    const device = await readDevice();
    const ownsRegistration = device?.userId === userId;
    if (!ownsRegistration && !mayHavePendingRegistration) return;
    let removed = false;
    if (ownsRegistration && !abort.signal.aborted) {
      try {
        const token = accessToken ?? await refreshAccessToken?.(abort.signal);
        if (token && !abort.signal.aborted) {
          const request = createApiClient(env.apiBaseUrl, nativeTransport, {
            accessToken: () => token,
            refresh: async () => refreshAccessToken?.(abort.signal),
          });
          await deleteDevice(device.id, id => request(`/me/devices/${encodeURIComponent(id)}`, {method: 'DELETE', signal: abort.signal}));
          removed = true;
        }
      } catch {
        // A native reset also invalidates the old installation token if REST is unavailable.
      }
    }
    const reset = await nativeReset(firebase).then(() => true, () => false);
    if (removed || reset) await resetGenericPassword({service});
  });
  try {
    await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function syncNotificationDevice(userId: string, session: number | undefined, token?: string) {
  return enqueue(async () => {
    assertApiSession(session);
    const firebase = configuredMessaging();
    if (!firebase) return;
    const device = await readDevice();
    if (device?.userId !== userId) return;
    if (await notificationPermission(firebase, false)) {
      await syncToken(firebase, userId, session, device, token);
    } else {
      await deleteDevice(device.id, id => notificationsApi.unregisterDevice(session, id));
      await resetGenericPassword({service});
      await nativeReset(firebase).catch(() => undefined);
    }
  });
}
