import type { AuthUser, Role } from "../shared/api/types";

export function user(roles: Role[] = ["BUYER"]): AuthUser {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    displayName: "Demo Buyer",
    email: "buyer@example.com",
    status: "ACTIVE",
    emailVerifiedAt: "2026-12-07T12:00:00Z",
    roles,
  };
}

export function success<T>(data: T) {
  return new Response(JSON.stringify({ data, meta: { requestId: "req-demo" } }), { status: 200 });
}

export function failure(status: number, code: string) {
  return new Response(JSON.stringify({ error: { code, message: "Test error" }, meta: { requestId: "req-demo" } }), { status });
}

export function webSession(roles: Role[] = ["BUYER"], accessToken = "test-access-token") {
  return { user: user(roles), accessToken, accessExpiresInSeconds: 900 };
}
