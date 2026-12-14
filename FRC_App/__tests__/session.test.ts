import {authApi, type MobileSession} from '../src/features/auth/api/auth-api';
import {request} from '../src/shared/api/client';
import {ApiError} from '../src/shared/api/envelope';
import {useSession} from '../src/shared/session/session-store';
import {secureStorage} from '../src/shared/session/secure-storage';

jest.mock('../src/features/auth/api/auth-api', () => ({
  authApi: {login: jest.fn(), refresh: jest.fn(), logout: jest.fn().mockResolvedValue({loggedOut: true})},
}));

const session = (userId: string, access: string, refresh: string): MobileSession => ({
  user: {id: userId, email: 'buyer@example.com', displayName: 'Lan Phạm', status: 'ACTIVE', emailVerifiedAt: '2026-12-07T00:00:00Z', roles: ['BUYER']},
  tokens: {accessToken: access, refreshToken: refresh, tokenType: 'Bearer', accessExpiresInSeconds: 900, refreshExpiresAt: '2027-01-07T00:00:00Z'},
});
const originalFetch = globalThis.fetch;
const unauthorized = {ok: false, status: 401, json: async () => ({error: {code: 'UNAUTHORIZED', message: 'Expired'}, meta: {requestId: 'r'}})};
const valid = {ok: true, status: 200, json: async () => ({data: {ok: true}, meta: {requestId: 'r'}})};

afterEach(async () => {
  await useSession.getState().logout();
  globalThis.fetch = originalFetch;
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

test('rotates the stored token and shares one refresh for concurrent 401s', async () => {
  jest.mocked(authApi.login).mockResolvedValue(session('buyer-1', 'old', 'old-refresh'));
  jest.mocked(authApi.refresh).mockResolvedValue(session('buyer-1', 'new', 'new-refresh'));
  const write = jest.spyOn(secureStorage, 'write');
  const transport = jest.fn().mockResolvedValueOnce(unauthorized).mockResolvedValueOnce(unauthorized).mockResolvedValue(valid);
  globalThis.fetch = transport;
  await useSession.getState().signIn({email: 'buyer@example.com', password: 'Example@123'});

  await expect(Promise.all([request('/private/a'), request('/private/b')])).resolves.toEqual([{ok: true}, {ok: true}]);

  expect(authApi.refresh).toHaveBeenCalledTimes(1);
  expect(authApi.refresh).toHaveBeenCalledWith('old-refresh');
  expect(write).toHaveBeenLastCalledWith('new-refresh');
  expect(transport.mock.calls.slice(2).every(([, options]) => options.headers.Authorization === 'Bearer new')).toBe(true);
});

test('does not apply an old refresh after logout and a new account login', async () => {
  const release: {resolve?: (value: MobileSession) => void} = {};
  const started = new Promise<void>(resolve => {
    jest.mocked(authApi.refresh).mockImplementation(() => {
      resolve();
      return new Promise(resolveRefresh => {release.resolve = resolveRefresh;});
    });
  });
  jest.mocked(authApi.login)
    .mockResolvedValueOnce(session('buyer-1', 'old', 'old-refresh'))
    .mockResolvedValueOnce(session('buyer-2', 'second', 'second-refresh'));
  globalThis.fetch = jest.fn().mockResolvedValue(unauthorized);
  await useSession.getState().signIn({email: 'buyer@example.com', password: 'Example@123'});
  const pending = request('/private/a').catch(error => error);
  await started;
  await useSession.getState().logout();
  await useSession.getState().signIn({email: 'another@example.com', password: 'Example@123'});
  release.resolve?.(session('buyer-1', 'late', 'late-refresh'));

  await expect(pending).resolves.toMatchObject({code: 'SESSION_CHANGED'});
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(useSession.getState().user?.id).toBe('buyer-2');
});

test('revokes the refreshed session when logging out after the access token expires', async () => {
  jest.mocked(authApi.login).mockResolvedValue(session('buyer-1', 'expired', 'old-refresh'));
  jest.mocked(authApi.logout).mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED', 'Expired'));
  jest.mocked(authApi.refresh).mockResolvedValue(session('buyer-1', 'latest', 'rotated'));
  const clear = jest.spyOn(secureStorage, 'clear');
  await useSession.getState().signIn({email: 'buyer@example.com', password: 'Example@123'});

  await useSession.getState().logout();

  expect(clear).toHaveBeenCalledTimes(1);
  expect(authApi.refresh).toHaveBeenCalledWith('old-refresh');
  expect(authApi.logout).toHaveBeenLastCalledWith('latest');
  expect(useSession.getState().phase).toBe('guest');
});

test('keeps the newly signed-in account when an earlier account refresh finishes later', async () => {
  const oldRefresh: {finish?: (value: MobileSession) => void} = {};
  const nextLogin: {finish?: (value: MobileSession) => void} = {};
  const started = new Promise<void>(resolve => {
    jest.mocked(authApi.refresh).mockImplementationOnce(() => {
      resolve();
      return new Promise(done => {oldRefresh.finish = done;});
    });
  });
  jest.mocked(authApi.login)
    .mockResolvedValueOnce(session('buyer-1', 'first', 'first-refresh'))
    .mockImplementationOnce(() => new Promise(done => {nextLogin.finish = done;}));
  globalThis.fetch = jest.fn().mockResolvedValue(unauthorized);
  await useSession.getState().signIn({email: 'buyer@example.com', password: 'Example@123'});
  const signingIn = useSession.getState().signIn({email: 'another@example.com', password: 'Example@123'});
  const requestResult = request('/me/favorites').catch(error => error);
  await started;
  nextLogin.finish?.(session('buyer-2', 'next', 'next-refresh'));
  await signingIn;
  oldRefresh.finish?.(session('buyer-1', 'late', 'late-refresh'));
  await expect(requestResult).resolves.toMatchObject({code: 'SESSION_CHANGED'});
  expect(useSession.getState().user?.id).toBe('buyer-2');
});

test('restores a cold session from the secure refresh credential', async () => {
  jest.spyOn(secureStorage, 'read').mockResolvedValue('persisted-refresh');
  jest.mocked(authApi.refresh).mockResolvedValue(session('buyer-1', 'new', 'rotated'));

  await useSession.getState().restore();

  expect(authApi.refresh).toHaveBeenCalledWith('persisted-refresh');
  expect(useSession.getState().phase).toBe('ready');
  expect(useSession.getState().user?.id).toBe('buyer-1');
});
