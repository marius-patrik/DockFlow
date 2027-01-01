import { uuidv7 } from '@dockflow/client/lib/uuidv7';
import { uuid } from 'drizzle-orm/pg-core';

/**
 * UUIDv7 primary keys for new user-visible tables (issue #305,
 * `.agents/requirements/database-design.md` D2).
 *
 * Existing serial tables migrate only when touched for another reason;
 * every new user-visible table uses `uuidv7PrimaryKey()` instead of
 * `serial('id')`. `.dev/scripts/db-audit.ts` enforces this: the legacy
 * serial tables are an allowlist ratchet that only shrinks.
 *
 * The pure mint/validate helpers live in `@dockflow/client/lib/` so the client send
 * path shares them without importing the DB layer; re-exported here
 * for existing DB-side imports.
 */
export { isUuidv7 } from '@dockflow/client/lib/is-uuidv7';
export { type Uuidv7Options, uuidv7 } from '@dockflow/client/lib/uuidv7';
export { uuidv7TimestampMs } from '@dockflow/client/lib/uuidv7-timestamp-ms';

/**
 * Drizzle column for a new user-visible table:
 *
 * ```ts
 * export const widgets = appSchema.table('widgets', {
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
