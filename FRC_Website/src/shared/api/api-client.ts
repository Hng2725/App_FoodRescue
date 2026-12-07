import { useSession } from "../../features/auth/session-store";
import { ApiError, request, type ApiOptions, type ApiPath } from "./http";

export interface ApiRequestOptions extends ApiOptions {
  auth?: boolean;
}

export async function apiRequest<T>(path: ApiPath, options: ApiRequestOptions = {}) {
  if (!options.auth) return request<T>(path, options);

  const before = useSession.getState();
  if (before.accessToken === null || before.user === null) throw new ApiError(401);
  try {
    return await request<T>(path, options, before.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    options.signal?.throwIfAborted();
    const current = useSession.getState();
    if (current.user?.id !== before.user.id) throw error;
    const token = current.accessToken !== before.accessToken
      ? current.accessToken
      : await current.refresh();
    if (token === null || useSession.getState().user?.id !== before.user.id) throw error;
    options.signal?.throwIfAborted();
    return request<T>(path, options, token);
  }
}
