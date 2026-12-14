import {getGenericPassword, resetGenericPassword, setGenericPassword} from 'react-native-keychain';
import {bindApiSession} from '../../../shared/api/client';
import {ApiError} from '../../../shared/api/envelope';
import {notificationsApi} from '../api/notifications-api';
import {notificationDeviceEnabled, setNotificationDeviceEnabled, syncNotificationDevice, unregisterNotificationDevice} from '../device-registration';
import {notificationPermission} from '../firebase-messaging';

const mockSdk = {
  deleteToken: jest.fn(), getToken: jest.fn(), setAutoInitEnabled: jest.fn(), registerDeviceForRemoteMessages: jest.fn(),
};
jest.mock('../firebase-messaging', () => ({
  configuredMessaging: () => ({sdk: mockSdk, messaging: {isDeviceRegisteredForRemoteMessages: true}}),
  notificationPermission: jest.fn(),
}));
jest.mock('../api/notifications-api', () => ({notificationsApi: {registerDevice: jest.fn(), unregisterDevice: jest.fn()}}));

const api = jest.mocked(notificationsApi);
const permission = jest.mocked(notificationPermission);
const fetchBefore = globalThis.fetch;
let stored: string | undefined;
let session: number;

beforeEach(() => {
  jest.resetAllMocks();
  stored = undefined;
  session = 1;
  bindApiSession({accessToken: () => 'new-session', refresh: async () => undefined, generation: () => session});
  jest.mocked(getGenericPassword).mockImplementation(async () => stored ? {
    password: stored, username: 'notification-device', service: 'service', storage: 'keychain' as never,
  } : false);
  jest.mocked(setGenericPassword).mockImplementation(async (_username, value) => {
    stored = value;
    return {service: 'service', storage: 'keychain' as never};
  });
  jest.mocked(resetGenericPassword).mockImplementation(async () => {stored = undefined; return true;});
  permission.mockResolvedValue(true);
  mockSdk.getToken.mockResolvedValue('test-firebase-token');
  mockSdk.deleteToken.mockResolvedValue(undefined);
  mockSdk.setAutoInitEnabled.mockResolvedValue(undefined);
  api.registerDevice.mockResolvedValue({id: 'device', platform: 'IOS', isActive: true});
});

afterEach(() => {globalThis.fetch = fetchBefore;});

it('keeps push disabled when system permission is denied', async () => {
  permission.mockResolvedValue(false);
  expect(await setNotificationDeviceEnabled('user', session, true)).toBe(false);
  expect(mockSdk.getToken).not.toHaveBeenCalled();
  expect(api.registerDevice).not.toHaveBeenCalled();
});

it('keeps failed token registrations out of secure storage', async () => {
  api.registerDevice.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_ERROR', 'Invalid token'));
  await expect(setNotificationDeviceEnabled('user', session, true)).rejects.toMatchObject({status: 400});
  expect(setGenericPassword).not.toHaveBeenCalled();
  expect(mockSdk.setAutoInitEnabled).not.toHaveBeenCalled();
});

it('retires the previous registration when the same account rotates its token', async () => {
  await setNotificationDeviceEnabled('user', session, true);
  api.registerDevice.mockResolvedValueOnce({id: 'new-device', platform: 'IOS', isActive: true});
  await syncNotificationDevice('user', session, 'rotated-firebase-token');
  expect(api.registerDevice).toHaveBeenLastCalledWith(session, {token: 'rotated-firebase-token', platform: 'IOS'});
  expect(api.unregisterDevice).toHaveBeenCalledWith(session, 'device');
  expect(await notificationDeviceEnabled('next-user')).toBe(false);
  await syncNotificationDevice('next-user', session, 'another-token');
  expect(api.registerDevice).toHaveBeenCalledTimes(2);
});

it('clears the device on logout using the old account credential', async () => {
  await setNotificationDeviceEnabled('user', session, true);
  session++;
  globalThis.fetch = jest.fn().mockResolvedValue({ok: true, status: 200, json: async () => ({data: {count: 1}, meta: {requestId: 'logout'}})});
  await unregisterNotificationDevice('user', 'old-access-token');
  expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('/me/devices/device'), expect.objectContaining({
    method: 'DELETE', headers: expect.objectContaining({Authorization: 'Bearer old-access-token'}),
  }));
  expect(mockSdk.deleteToken).toHaveBeenCalledTimes(1);
  expect(await notificationDeviceEnabled('user')).toBe(false);
});

it('retries device removal using the prior account refresh when its access token expired', async () => {
  await setNotificationDeviceEnabled('user', session, true);
  session++;
  const refresh = jest.fn().mockResolvedValue('replacement-old-account-token');
  globalThis.fetch = jest.fn()
    .mockResolvedValueOnce({ok: false, status: 401})
    .mockResolvedValueOnce({ok: true, status: 200, json: async () => ({data: {count: 1}, meta: {requestId: 'logout-retry'}})});
  await unregisterNotificationDevice('user', 'expired-old-token', refresh);
  expect(refresh).toHaveBeenCalledWith(expect.anything());
  expect(globalThis.fetch).toHaveBeenLastCalledWith(expect.stringContaining('/me/devices/device'), expect.objectContaining({
    headers: expect.objectContaining({Authorization: 'Bearer replacement-old-account-token'}),
  }));
});
