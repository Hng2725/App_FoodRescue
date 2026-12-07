import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSession } from "../features/auth/session-store";
import { emailError, nameError, passwordError, safeReturnPath, tokenError } from "../features/auth/validation";
import { apiRequest } from "../shared/api/api-client";
import { isApiFailure, isApiSuccess } from "../shared/api/envelope";
import { apiErrorMessage, ApiError } from "../shared/api/http";
import { failure, success, user, webSession } from "./fixtures";

beforeEach(() => {
  useSession.setState({ status: "authenticated", user: user(), accessToken: "initial" });
});

describe("shared API logic", () => {
  it("checks envelopes and extracts the cursor", async () => {
    expect(isApiFailure({ error: { message: "wrong" } })).toBe(false);
    expect(isApiFailure({ error: { code: "X", message: "wrong" }, meta: { requestId: "r" } })).toBe(true);
    expect(isApiSuccess({ data: {}, meta: { requestId: "r", cursor: 1 } })).toBe(false);
    expect(isApiSuccess(null)).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ data: [1], meta: { requestId: "r", cursor: "next" } }),
    )));
    await expect(apiRequest<number[]>("/offers")).resolves.toEqual({ data: [1], meta: { requestId: "r", cursor: "next" } });
  });

  it("returns 400, 403 and 404 as typed errors without attempting refresh", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(failure(400, "VALIDATION_ERROR"))
      .mockResolvedValueOnce(failure(403, "FORBIDDEN"))
      .mockResolvedValueOnce(failure(404, "NOT_FOUND"));
    vi.stubGlobal("fetch", fetch);
    await expect(apiRequest("/users/me", { auth: true })).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    await expect(apiRequest("/users/me", { auth: true })).rejects.toMatchObject({ status: 403 });
    await expect(apiRequest("/users/me", { auth: true })).rejects.toMatchObject({ status: 404 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(apiErrorMessage(new ApiError(403))).toContain("không có quyền");
    expect(apiErrorMessage(new ApiError(404))).toContain("Không tìm thấy");
  });

  it("refreshes once for simultaneous 401 responses and retries each with the new JWT", async () => {
    const fetch = vi.fn(async (path: string, input: RequestInit) => {
      if (path === "/api/v1/auth/web/refresh") return success(webSession(["BUYER"], "rotated"));
      if (new Headers(input.headers).get("Authorization") === "Bearer initial") {
        return failure(401, "AUTH_SESSION_REVOKED");
      }
      expect(new Headers(input.headers).get("Authorization")).toBe("Bearer rotated");
      return success({ ok: true });
    });
    vi.stubGlobal("fetch", fetch);
    const results = await Promise.all([apiRequest("/one", { auth: true }), apiRequest("/two", { auth: true })]);
    expect(results.map(({ data }) => data)).toEqual([{ ok: true }, { ok: true }]);
    expect(fetch.mock.calls.filter(([path]) => path.endsWith("/refresh"))).toHaveLength(1);
  });

  it("does not enter a refresh loop when the retried request also receives 401", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(failure(401, "AUTH_SESSION_REVOKED"))
      .mockResolvedValueOnce(success(webSession())).mockResolvedValueOnce(failure(401, "AUTH_SESSION_REVOKED"));
    vi.stubGlobal("fetch", fetch);
    await expect(apiRequest("/users/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("falls back to anonymous after the refresh cookie is rejected", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(failure(401, "AUTH_SESSION_REVOKED"))
      .mockResolvedValueOnce(failure(401, "AUTH_SESSION_REVOKED"));
    vi.stubGlobal("fetch", fetch);
    await expect(apiRequest("/users/me", { auth: true })).rejects.toMatchObject({ status: 401 });
    expect(useSession.getState()).toMatchObject({ status: "anonymous", accessToken: null, user: null });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps login return destinations on the current site", () => {
    expect(safeReturnPath("/orders?status=PENDING")).toBe("/orders?status=PENDING");
    for (const url of ["https://example.org", "//example.org", "/\\example.org", "/\n/example.org", 12]) {
      expect(safeReturnPath(url)).toBe("/account");
    }
  });

  it("validates registration and recovery fields", () => {
    expect(emailError("buyer@example.com")).toBeUndefined();
    expect(emailError("buyer")).toBeDefined();
    expect(passwordError("GoodPass1")).toBeUndefined();
    expect(passwordError("letters-only")).toBeDefined();
    expect(nameError("A")).toBeDefined();
    expect(tokenError("z".repeat(32))).toBeUndefined();
  });
});
