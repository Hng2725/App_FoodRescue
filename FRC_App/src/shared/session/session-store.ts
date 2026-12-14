import {create} from 'zustand';
import {authApi, type AuthUser, type MobileSession} from '../../features/auth/api/auth-api';
import {unregisterNotificationDevice} from '../../features/notifications/device-registration';
import {bindApiSession} from '../api/client';
import {ApiError} from '../api/envelope';
import {queryClient} from '../api/query-client';
import {secureStorage} from './secure-storage';

type Phase = 'booting' | 'guest' | 'ready' | 'retry';
interface SessionState {
  phase: Phase;
  user: AuthUser | null;
  restore(): Promise<void>;
  signIn(credentials: {email: string; password: string}): Promise<void>;
  signInWithGoogle(idToken: string): Promise<void>;
  reloadUser(): Promise<AuthUser | null>;
  updateUser(user: AuthUser): void;
  logout(): Promise<void>;
}

let generation = 0;
let signInAttempt = 0;
let accessToken: string | undefined;
let refreshToken: string | undefined;
let previousAccessToken: string | undefined;
let storageQueue: Promise<void> = Promise.resolve();
let refreshFlight: {generation: number; promise: Promise<string | undefined>} | undefined;

function serializeStorage(action: () => Promise<void>) {
  const task = storageQueue.then(action);
  storageQueue = task.catch(() => undefined);
  return task;
}

async function applySession(session: MobileSession, owner: number) {
  if (owner !== generation) return;
  await serializeStorage(async () => {
    if (owner === generation) await secureStorage.write(session.tokens.refreshToken);
  });
  if (owner !== generation) return;
  previousAccessToken = accessToken;
  accessToken = session.tokens.accessToken;
  refreshToken = session.tokens.refreshToken;
  useSession.setState({phase: 'ready', user: session.user});
}

async function clearSession() {
  generation++;
  accessToken = undefined;
  refreshToken = undefined;
  previousAccessToken = undefined;
  useSession.setState({phase: 'guest', user: null});
  queryClient.clear();
  await serializeStorage(secureStorage.clear);
}

async function renew(failedToken?: string): Promise<string | undefined> {
  if (failedToken && failedToken !== accessToken) {
    return failedToken === previousAccessToken ? accessToken : undefined;
  }
  const owner = generation;
  if (refreshFlight?.generation === owner) return refreshFlight.promise;
  if (!refreshToken) return undefined;
  const token = refreshToken;
  const promise = (async () => {
    try {
      const session = await authApi.refresh(token);
      await applySession(session, owner);
      return owner === generation ? accessToken : undefined;
    } catch (error) {
      if (owner !== generation) return undefined;
      if (error instanceof ApiError && [400, 401, 403].includes(error.status)) {
        await clearSession();
        return undefined;
      }
      throw error;
    } finally {
      if (refreshFlight?.generation === owner) refreshFlight = undefined;
    }
  })();
  refreshFlight = {generation: owner, promise};
  return promise;
}

async function authenticate(load: () => Promise<MobileSession>) {
  const attempt = ++signInAttempt;
  const previousSession = generation;
  const session = await load();
  if (attempt !== signInAttempt || previousSession !== generation) return;
  const owner = ++generation;
  accessToken = undefined;
  refreshToken = undefined;
  previousAccessToken = undefined;
  queryClient.clear();
  await applySession(session, owner);
}

async function revokeRemote(token?: string, credential?: string) {
  if (token) {
    try {
      await authApi.logout(token);
      return;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
    }
  }
  if (credential) {
    const rotated = await authApi.refresh(credential);
    await authApi.logout(rotated.tokens.accessToken);
  }
}

export const useSession = create<SessionState>((set, get) => ({
  phase: 'booting',
  user: null,
  async restore() {
    if (get().phase === 'ready') return;
    const owner = generation;
    set({phase: 'booting'});
    try {
      await storageQueue;
      const token = await secureStorage.read();
      if (owner !== generation || get().phase === 'ready') return;
      if (!token) {
        set({phase: 'guest'});
        return;
      }
      refreshToken = token;
      await renew();
    } catch {
      if (owner === generation) set({phase: 'retry'});
    }
  },
  signIn: body => authenticate(() => authApi.login(body)),
  signInWithGoogle: idToken => authenticate(() => authApi.google(idToken)),
  async reloadUser() {
    if (!get().user) return null;
    const owner = generation;
    const {user} = await authApi.me();
    if (owner !== generation) return null;
    get().updateUser(user);
    return user;
  },
  updateUser(user) {
    if (get().user?.id === user.id) set({user});
  },
  async logout() {
    const token = accessToken;
    const credential = refreshToken;
    const userId = get().user?.id;
    const clearing = clearSession();
    let renewedToken: string | undefined;
    const remote = unregisterNotificationDevice(userId, token, async signal => {
      if (!credential) return undefined;
      renewedToken = (await authApi.refresh(credential, signal)).tokens.accessToken;
      return renewedToken;
    }).catch(() => undefined)
      .then(() => revokeRemote(renewedToken ?? token, renewedToken ? undefined : credential)).catch(() => undefined);
    await Promise.all([clearing, remote]);
  },
}));

bindApiSession({accessToken: () => accessToken, refresh: renew, generation: () => generation});
