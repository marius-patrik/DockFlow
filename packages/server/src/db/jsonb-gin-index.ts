import { index, type PgColumn } from 'drizzle-orm/pg-core';

/**
 * GIN `jsonb_path_ops` index (database.md §3) for JSONB columns that
 * serve containment queries (`@>`): tag/metadata filtering and
 * playlist-membership lookups. `jsonb_path_ops` is smaller and faster
 * than the default opclass for containment-only access; key-existence
 * (`?`) queries are not served and stay off these columns by design.
 */
// The extra-config column drizzle hands schema callbacks carries
// `.op()` (ExtraConfigColumn); plain PgColumn does not declare it.
export function jsonbGinIndex<
  T extends PgColumn & { op(opClass: 'jsonb_path_ops'): Omit<T, 'op'> },
>(tableName: string, column: T) {
  return index(`${tableName}_${column.name}_gin_idx`).using(
    'gin',
    column.op('jsonb_path_ops') as Parameters<ReturnType<typeof index>['using']>[1],
  );
}
