import { REDACTED, SENSITIVE_KEY } from './audit-outbox';

/** Deep-copy a JSON-shaped value with secret-shaped keys redacted. */
export function redactAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        SENSITIVE_KEY.test(key) ? REDACTED : redactAuditValue(entry),
      ]),
    );
  }
  return value;
}
