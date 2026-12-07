import { describe, expect, it } from "vitest";
import { parseEnvironment } from "../../src/config/environment";

const validEnvironment = {
  NODE_ENV: "test",
  PORT: "3001",
  DATABASE_URL: "postgresql://foodrescue:secret@localhost:5432/foodrescue",
  DIRECT_URL: "postgresql://foodrescue:secret@localhost:5432/foodrescue",
  JWT_ACCESS_SECRET: "test-access-secret-that-is-at-least-32-characters",
};

describe("database environment", () => {
  it("parses a valid PostgreSQL configuration", () => {
    expect(parseEnvironment(validEnvironment)).toMatchObject({
      NODE_ENV: "test",
      PORT: 3001,
      DATABASE_URL: validEnvironment.DATABASE_URL,
    });
  });

  it("rejects a non-PostgreSQL database URL", () => {
    expect(() =>
      parseEnvironment({ ...validEnvironment, DATABASE_URL: "mysql://localhost/app" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("rejects a short access-token signing secret", () => {
    expect(() =>
      parseEnvironment({ ...validEnvironment, JWT_ACCESS_SECRET: "too-short" }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it("uses safe local defaults for development-only settings", () => {
    const parsed = parseEnvironment({
      DATABASE_URL: validEnvironment.DATABASE_URL,
      JWT_ACCESS_SECRET: validEnvironment.JWT_ACCESS_SECRET,
    });

    expect(parsed.NODE_ENV).toBe("development");
    expect(parsed.PORT).toBe(3000);
    expect(parsed.DIRECT_URL).toBe(validEnvironment.DATABASE_URL);
  });

  it("merges the web, Android and iOS Google client allowlists", () => {
    const parsed = parseEnvironment({
      ...validEnvironment,
      GOOGLE_WEB_CLIENT_IDS: "web-1,web-2",
      GOOGLE_ANDROID_CLIENT_IDS: "android-1",
      GOOGLE_IOS_CLIENT_IDS: "ios-1,web-1",
    });

    expect(parsed.GOOGLE_CLIENT_IDS).toEqual([
      "web-1",
      "web-2",
      "android-1",
      "ios-1",
    ]);
  });

  it("refuses a local-only email adapter in production", () => {
    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        NODE_ENV: "production",
        EMAIL_PROVIDER: "local",
      }),
    ).toThrow(/EMAIL_PROVIDER must be resend/);
  });
});
