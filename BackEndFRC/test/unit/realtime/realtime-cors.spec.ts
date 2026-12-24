import { describe, expect, it } from "vitest";
import { isAllowedRealtimeOrigin } from "../../../src/realtime/realtime.gateway";

describe("RealtimeGateway CORS origin validation (HIGH-06)", () => {
  const env = {
    CORS_ORIGINS: "http://localhost:3000,https://campus.foodrescue.vn",
    APP_PUBLIC_URL: "https://app.foodrescue.vn/path",
  } as unknown as NodeJS.ProcessEnv;

  it("allows native clients without an Origin header", () => {
    expect(isAllowedRealtimeOrigin(undefined, env)).toBe(true);
  });

  it("allows origins configured in CORS_ORIGINS and APP_PUBLIC_URL", () => {
    expect(isAllowedRealtimeOrigin("http://localhost:3000", env)).toBe(true);
    expect(isAllowedRealtimeOrigin("https://campus.foodrescue.vn", env)).toBe(true);
    expect(isAllowedRealtimeOrigin("https://app.foodrescue.vn", env)).toBe(true);
  });

  it("rejects untrusted web origins", () => {
    expect(isAllowedRealtimeOrigin("https://evil.example.com", env)).toBe(false);
  });
});
