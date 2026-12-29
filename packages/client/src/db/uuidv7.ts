import { uuid } from 'drizzle-orm/pg-core';

/**
 * UUIDv7 primary keys for new user-visible tables (issue #305,
 * `.agents/notes/plans/database-design.md` D2).
 *
 * Existing serial tables migrate only when touched for another reason;
 * every new user-visible table uses `uuidv7PrimaryKey()` instead of
 * `serial('id')`. `.dev/scripts/db-audit.ts` enforces this: the 33 legacy
 * serial tables are an allowlist ratchet that only shrinks.
 *
 * UUIDv7 (RFC 9562 §5.7) is client-generatable and time-sortable at
 * millisecond granularity: 48-bit Unix ms timestamp, version 7,
 * variant `10`, remaining bits random. Ids minted in the same
 * millisecond sort by their random bits, not by creation order.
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

const UUIDV7_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidv7(value: string): boolean {
  return UUIDV7_RE.test(value);
}

/** Embedded creation time (ms since epoch), or null if not a UUIDv7. */
export function uuidv7TimestampMs(value: string): number | null {
  if (!isUuidv7(value)) return null;
  return Number.parseInt(value.replaceAll('-', '').slice(0, 12), 16);
}

/**
 * Drizzle column for a new user-visible table:
 *
 * ```ts
 * export const widgets = pgTable('widgets', {
 *   id: uuidv7PrimaryKey(),
 *   userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
 *   ...
 * });
 * ```
 *
 * The id is generated app-side on insert (`$defaultFn`), so it is known
 * before the row reaches Postgres and usable in URLs/MCP immediately.
 * Do not use `uuid('id').defaultRandom()` — that is UUIDv4, not v7;
 * db-audit rejects it.
 */
export function uuidv7PrimaryKey(name = 'id') {
  return uuid(name)
    .primaryKey()
    .$defaultFn(() => uuidv7());
}

/**
 * Nullable UUIDv7 column for the expand phase of a serial-PK
 * migration (PLAN row 67; SQL in `uuidv7-expand-sql.ts`): new rows
 * mint their future PK app-side while the serial `id` remains the
 * PK until the contract phase. Pair with a unique index on the
 * column in the table definition.
 */
export function uuidv7ExpandColumn(name = 'uuid_id') {
  return uuid(name).$defaultFn(() => uuidv7());
}
