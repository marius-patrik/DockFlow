const UUIDV7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** True when `value` is a canonical UUIDv7 string (RFC 9562 §5.7). */
export function isUuidv7(value: string): boolean {
  return UUIDV7_RE.test(value);
}
