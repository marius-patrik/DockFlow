import { index, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * GIN `jsonb_path_ops` index (database.md §3) for JSONB columns that
 * serve containment queries (`@>`): tag/metadata filtering and
 * playlist-membership lookups. `jsonb_path_ops` is smaller and faster
 * than the default opclass for containment-only access; key-existence
 * (`?`) queries are not served and stay off these columns by design.
 */
export function jsonbGinIndex(tableName: string, column: PgColumn) {
  return index(`${tableName}_${column.name}_gin_idx`).using('gin', column.op('jsonb_path_ops'));
}
