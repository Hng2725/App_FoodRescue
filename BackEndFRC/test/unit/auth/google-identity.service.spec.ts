import { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import { GoogleIdentityService } from "../../../src/auth/google-identity.service";

const allowedAudience = "web-client.apps.googleusercontent.com";

function serviceFor(payload: Record<string, unknown>) {
  const verifier = {
    verifyIdToken: vi.fn().mockResolvedValue({
      getPayload: () => payload,
    }),
  };
  return new GoogleIdentityService(
    new ConfigService({ GOOGLE_CLIENT_IDS: [allowedAudience] }),
    verifier as never,
  );
}

const validPayload = {
  sub: "google-subject-1",
  aud: allowedAudience,
  iss: "https://accounts.google.com",
  email: "Student@Campus.EDU.VN",
  email_verified: true,
  name: "Campus Student",
  picture: "https://example.test/avatar.png",
};

describe("GoogleIdentityService", () => {
  it("returns a normalized identity only for a verified Google email", async () => {
    const service = serviceFor(validPayload);

    await expect(service.verify("signed-google-id-token")).resolves.toEqual({
      providerAccountId: "google-subject-1",
      email: "student@campus.edu.vn",
      displayName: "Campus Student",
      avatarUrl: "https://example.test/avatar.png",
    });
  });

  it.each([
    ["audience", { aud: "another-client.apps.googleusercontent.com" }],
    ["issuer", { iss: "https://attacker.example" }],
  ])("rejects a token with the wrong %s", async (_name, patch) => {
    const service = serviceFor({ ...validPayload, ...patch });

    await expect(service.verify("signed-google-id-token")).rejects.toMatchObject({
      code: "AUTH_GOOGLE_INVALID_TOKEN",
      status: 401,
    });
  });

  it("rejects a Google identity whose email is not verified", async () => {
    const service = serviceFor({ ...validPayload, email_verified: false });

    await expect(service.verify("signed-google-id-token")).rejects.toMatchObject({
      code: "AUTH_GOOGLE_EMAIL_UNVERIFIED",
      status: 403,
    });
  });
});
