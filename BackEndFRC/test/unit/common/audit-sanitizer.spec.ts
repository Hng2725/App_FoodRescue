import { describe, expect, it } from "vitest";
import { sanitizeAuditValue } from "../../../src/common/audit/audit-sanitizer";

describe("audit sanitizer", () => {
  it("removes credentials, raw tokens, signed URLs and document content recursively", () => {
    expect(sanitizeAuditValue({ email: "safe@campus.edu.vn", password: "secret", refreshToken: "raw", nested: { signedUrl: "https://secret", documentContent: "private" } })).toEqual({ email: "safe@campus.edu.vn", nested: {} });
  });
});
