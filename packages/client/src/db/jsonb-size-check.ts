import { sql } from 'drizzle-orm';
import { check, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * DB-level JSONB size caps (database.md §3): app-side bounded-JSON
 * validation (`packages/server/src/bounded-json.ts`) is the first gate; this
 * CHECK is the backstop so no writer — raw SQL, job, import — can
 * store an unbounded payload. Caps are generous tiers above the app
 * caps, sized by payload class, so legitimate documents never trip
 * them while runaway blobs fail at the row.
 */
export const JSONB_SIZE_CAPS = {
  /** Whole-document payloads (editor scenes, decks, workbooks). */
  document: 32 * 1024 * 1024,
  /** Large lists/snapshots (playlist membership, queue, shares). */
  list: 4 * 1024 * 1024,
  /** Message parts and other rich per-row payloads. */
  parts: 8 * 1024 * 1024,
  /** Metadata blobs (extended/file metadata, analysis, responses). */
  metadata: 1024 * 1024,
  /** Small auxiliary JSONB (tags, urls, rects, rules, kdf params). */
  auxiliary: 256 * 1024,
} as const;

export type JsonbSizeCapTier = keyof typeof JSONB_SIZE_CAPS;

export function jsonbSizeCheck(tableName: string, column: PgColumn, tier: JsonbSizeCapTier) {
  return check(
    `${tableName}_${column.name}_size_cap`,
    sql`${column} is null or pg_column_size(${column}) <= ${sql.raw(String(JSONB_SIZE_CAPS[tier]))}`,
  );
}
