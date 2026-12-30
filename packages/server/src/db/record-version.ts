import { sql } from 'drizzle-orm';
import { check, integer, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * `version` optimistic-concurrency counter for editable current-state
 * rows (database.md §10: settings/layouts/metadata). Starts at 1 and
 * every writer increments it atomically in the same UPDATE/upsert
 * (`version = version + 1`), so a writer naming the `baseVersion` it
 * read conflicts (409/merge) instead of clobbering a newer save —
 * unlike `updated_at`, the counter cannot alias two saves inside one
 * clock tick. `integer not null default 1` is the migration-safe
 * form: pre-existing rows backfill to 1 via Postgres' metadata-only
 * default, with no table rewrite. `nodes.version` (the metadata
 * identity row) predates this helper and carries the same shape.
 */
export function recordVersionColumn() {
  return integer('version').notNull().default(1);
}

/** Record versions start at 1; 0/negative can only be a writer bug. */
export function recordVersionCheck(tableName: string, column: PgColumn) {
  return check(`${tableName}_version_positive`, sql`${column} >= 1`);
}
