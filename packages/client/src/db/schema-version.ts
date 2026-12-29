import { sql } from 'drizzle-orm';
import { check, integer, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * `schema_version` for jsonb document/payload tables (database-design D4,
 * issue #295): the version of the jsonb payload shape stored beside it, so
 * readers can migrate-on-read instead of guessing from the blob.
 *
 * `integer not null default 1` is the migration-safe form: adding it to an
 * existing table backfills every pre-existing row to 1 (the only shape ever
 * written so far) via Postgres' metadata-only default, with no table
 * rewrite and no window where rows carry NULL. Writers that introduce a
 * new payload shape must bump the value they write; the column default
 * stays 1 so old writers keep producing valid rows.
 */
export function schemaVersionColumn() {
  return integer('schema_version').notNull().default(1);
}

/** Payload versions start at 1; 0/negative can only be a writer bug. */
export function schemaVersionCheck(tableName: string, column: PgColumn) {
  return check(`${tableName}_schema_version_positive`, sql`${column} >= 1`);
}
