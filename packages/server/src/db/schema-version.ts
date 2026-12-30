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

/**
 * The payload shape version this build writes. Every jsonb payload table
 * is at version 1 today; introducing a new shape bumps this constant,
 * adds the step migrator for readers, and writers stamp the new value
 * explicitly (the column default stays 1 for old writers).
 */
export const CURRENT_PAYLOAD_SCHEMA_VERSION = 1;

/** A stored payload this build cannot safely read. Fail closed. */
export class PayloadSchemaVersionError extends Error {
  readonly table: string;
  readonly storedVersion: number;
  constructor(table: string, storedVersion: number, detail: string) {
    super(`${table} payload schema_version ${storedVersion}: ${detail}`);
    this.name = 'PayloadSchemaVersionError';
    this.table = table;
    this.storedVersion = storedVersion;
  }
}

/** One migrate-on-read step: payload at version `v` → payload at `v + 1`. */
export type PayloadMigrator = (payload: unknown) => unknown;

/**
 * Read a versioned jsonb payload (database-contracts §5): validate the
 * stored `schema_version`, migrate old shapes forward step by step, and
 * return the current-shape payload. A payload written by a newer build
 * (stored version above current) is refused rather than silently
 * misread — the next save would otherwise overwrite fields this build
 * does not understand. A missing step migrator is likewise an error:
 * guessing at an old shape is how payloads get corrupted.
 */
/**
 * Refuse a stored version this build cannot read (invalid, or written
 * by a newer build) without touching the payload itself — writers use
 * this before overwriting a row they have not read.
 */
export function assertReadableSchemaVersion(
  table: string,
  storedVersion: number,
  currentVersion: number = CURRENT_PAYLOAD_SCHEMA_VERSION,
): void {
  if (!Number.isSafeInteger(storedVersion) || storedVersion < 1) {
    throw new PayloadSchemaVersionError(table, storedVersion, 'version must be an integer >= 1');
  }
  if (storedVersion > currentVersion) {
    throw new PayloadSchemaVersionError(
      table,
      storedVersion,
      `written by a newer build (this build reads up to ${currentVersion}); refusing to misread it`,
    );
  }
}

export function readVersionedPayload<T>(
  table: string,
  storedVersion: number,
  payload: unknown,
  migrators: Readonly<Record<number, PayloadMigrator>> = {},
  currentVersion: number = CURRENT_PAYLOAD_SCHEMA_VERSION,
): T {
  assertReadableSchemaVersion(table, storedVersion, currentVersion);
  let migrated = payload;
  for (let version = storedVersion; version < currentVersion; version += 1) {
    const step = migrators[version];
    if (!step) {
      throw new PayloadSchemaVersionError(
        table,
        storedVersion,
        `no migrate-on-read step from version ${version} to ${version + 1}`,
      );
    }
    migrated = step(migrated);
  }
  return migrated as T;
}

/**
 * Read-validate an object payload: stored jsonb that is not a plain
 * object (double-encoded string, array, scalar) is corrupt for the
 * settings/layouts shape and surfaces as an error, not a silent reset.
 */
export function readVersionedObjectPayload(
  table: string,
  storedVersion: number,
  payload: unknown,
  migrators: Readonly<Record<number, PayloadMigrator>> = {},
): Record<string, unknown> {
  const migrated = readVersionedPayload<unknown>(table, storedVersion, payload, migrators);
  if (typeof migrated !== 'object' || migrated === null || Array.isArray(migrated)) {
    throw new PayloadSchemaVersionError(
      table,
      storedVersion,
      'payload is not a JSON object; refusing to treat it as empty',
    );
  }
  return migrated as Record<string, unknown>;
}
