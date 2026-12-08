import {env} from '../config/env';
import {ApiError, isApiFailure, isRecord} from './envelope';
import {nativeTransport} from './native-transport';

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  headers?: Readonly<Record<string, string>>;
  signal?: AbortSignal;
  sessionGeneration?: number;
}

type Transport = (url: string, init: RequestInit & {redirect: 'error'}) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
export type ApiRequest = <T>(path: string, options?: ApiRequestOptions) => Promise<T>;
export interface SessionBindings {
  accessToken(): string | undefined;
  refresh(failedToken: string): Promise<string | undefined>;
  generation?(): number | undefined;
}

function assertGeneration(expected: number | undefined, current: number | undefined) {
  if (expected !== undefined && current !== expected) {
    throw new ApiError(0, 'SESSION_CHANGED', 'The request belongs to a previous session');
  }
}

export function createApiClient(baseUrl: string, transport: Transport, session?: SessionBindings): ApiRequest {
  const prefix = baseUrl.replace(/\/+$/, '') + '/api/v1';
  return async function request<T>(path: string, options: ApiRequestOptions = {}) {
    const urlPath = path.split('?')[0];
    if (!/^\/(?!\/)/.test(urlPath) || /[\\#\s]/.test(urlPath) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(urlPath) || /%2e|%2f|%5c/i.test(urlPath)) {
      throw new ApiError(0, 'INVALID_API_PATH', 'Expected a relative API path');
    }
    if (!baseUrl) throw new ApiError(0, 'MISSING_API_URL', 'API_BASE_URL is required');
    const owner = options.auth === false ? undefined : options.sessionGeneration ?? session?.generation?.();
    const assertCurrent = () => assertGeneration(owner, session?.generation?.());
    assertCurrent();
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const customHeaders = Object.fromEntries(Object.entries(options.headers ?? {}).filter(([name]) => name.toLowerCase() !== 'authorization'));
    const send = async (token?: string) => {
      const headers: Record<string, string> = {Accept: 'application/json', ...customHeaders};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = 'Bearer ' + token;
      try {
        return await transport(prefix + path, {method: options.method ?? 'GET', headers, body, signal: options.signal, redirect: 'error'});
      } catch (error) {
        if (options.signal?.aborted) throw error;
        throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
      }
    };

    const accessToken = options.auth === false ? undefined : session?.accessToken();
    let response = await send(accessToken);
    assertCurrent();
    if (response.status === 401 && accessToken && !options.signal?.aborted) {
      const replacement = await session?.refresh(accessToken);
      assertCurrent();
      if (replacement && !options.signal?.aborted) response = await send(replacement);
    }
    const value: unknown = await response.json().catch(() => null);
    assertCurrent();
    if (!response.ok || isApiFailure(value)) {
      if (isApiFailure(value)) throw new ApiError(response.status, value.error.code, value.error.message, value.meta.requestId, value.error.details);
      throw new ApiError(response.status, 'HTTP_ERROR', 'Request failed');
    }
    if (!isRecord(value) || !('data' in value) || !isRecord(value.meta) || typeof value.meta.requestId !== 'string') {
      throw new ApiError(response.status, 'INVALID_ENVELOPE', 'Invalid API response');
    }
    return value.data as T;
  };
}

let bindings: SessionBindings | undefined;
export function bindApiSession(session: SessionBindings) {
  bindings = session;
}
export const currentApiSession = () => bindings?.generation?.();
export const assertApiSession = (owner: number | undefined) => assertGeneration(owner, currentApiSession());
export const request = createApiClient(env.apiBaseUrl, nativeTransport, {
  accessToken: () => bindings?.accessToken(),
  refresh: failed => bindings?.refresh(failed) ?? Promise.resolve(undefined),
  generation: currentApiSession,
});
