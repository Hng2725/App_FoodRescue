import { create } from "zustand";
import { ApiError, request } from "../../shared/api/http";
import type { AuthUser, LoginInput, WebSession } from "../../shared/api/types";

interface SessionState {
  status: "loading" | "anonymous" | "authenticated" | "unavailable";
  user: AuthUser | null;
  accessToken: string | null;
  restore: () => Promise<void>;
  refresh: () => Promise<string | null>;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: AuthUser) => void;
}

type SessionSnapshot = Pick<SessionState, "status" | "user" | "accessToken">;
const initialSession: SessionSnapshot = { status: "loading", user: null, accessToken: null };
const anonymous: SessionSnapshot = { status: "anonymous", user: null, accessToken: null };

async function withSessionCookie<T>(callback: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request("foodrescue-session", callback) : callback();
}

export const useSession = create<SessionState>((set, get) => {
  let queue: Promise<unknown> = Promise.resolve();
  let refreshing: Promise<string | null> | undefined;

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(() => withSessionCookie(operation));
    queue = result.catch(() => undefined);
    return result;
  }

  function setSession({ user, accessToken }: WebSession): void {
    set({ status: "authenticated", user, accessToken });
  }

  return {
    ...initialSession,
    async restore() {
      if (get().status === "unavailable") set(initialSession);
      if (get().status === "loading") await get().refresh();
    },
    refresh() {
      refreshing ??= enqueue(async () => {
        try {
          const { data } = await request<WebSession>("/auth/web/refresh", { method: "POST" });
          setSession(data);
          return data.accessToken;
        } catch (error) {
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            set(anonymous);
            return null;
          }
          if (get().status === "loading") {
            set({ ...initialSession, status: "unavailable" });
            return null;
          }
          throw error;
        }
      }).finally(() => { refreshing = undefined; });
      return refreshing;
    },
    async login(input) {
      await enqueue(async () => {
        const { data } = await request<WebSession>("/auth/web/login", { method: "POST", body: input });
        setSession(data);
      });
    },
    async logout() {
      await enqueue(async () => {
        await request("/auth/web/logout", { method: "POST" });
        set(anonymous);
      });
    },
    updateUser(user) {
      if (get().user?.id === user.id) set({ user });
    },
  };
});
