/**
 * UUIDv7 (RFC 9562 §5.7): client-generatable, time-sortable at
 * millisecond granularity — 48-bit Unix ms timestamp, version 7,
 * variant `10`, remaining bits random. Ids minted in the same
 * millisecond sort by their random bits, not by creation order.
 * Shared by the client send path (chat `client_id`) and the DB
 * layer (`packages/server/src/db/uuidv7.ts` column helpers).
 */
export interface Uuidv7Options {
  /** Milliseconds since the Unix epoch; defaults to `Date.now()`. */
  now?: number;
  /** 16 random bytes; defaults to `crypto.getRandomValues`. */
  randomBytes?: Uint8Array;
}

const MAX_TIMESTAMP_MS = 2 ** 48 - 1;

export function uuidv7(options: Uuidv7Options = {}): string {
  const now = options.now ?? Date.now();
  if (!Number.isInteger(now) || now < 0 || now > MAX_TIMESTAMP_MS) {
    throw new RangeError(`uuidv7 timestamp out of 48-bit range: ${now}`);
  }
  const bytes = options.randomBytes
    ? Uint8Array.from(options.randomBytes)
    : crypto.getRandomValues(new Uint8Array(16));
  if (bytes.length !== 16) {
    throw new RangeError(`uuidv7 randomBytes must be 16 bytes, got ${bytes.length}`);
  }
  // 48-bit big-endian millisecond timestamp.
  let remaining = now;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = remaining % 256;
    remaining = Math.floor(remaining / 256);
  }
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f); // version 7
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // variant 10
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
