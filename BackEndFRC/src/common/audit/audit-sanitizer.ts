const SENSITIVE = /(password|secret|token|signed.?url|document.?content|authorization|cookie)/i;

export function sanitizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeAuditValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !SENSITIVE.test(key)).map(([key, item]) => [key, sanitizeAuditValue(item)]));
  }
  return value;
}
