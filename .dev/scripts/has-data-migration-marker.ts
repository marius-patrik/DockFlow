const DATA_MIGRATION_MARKER = /^\s*--\s*data-migration:/im;

/**
 * True when the migration declares its INSERTs as a data migration
 * (backfill of existing rows). Seed/reference data lives in seed
 * scripts, never in schema migrations (database.md §5), so an
 * undeclared INSERT is treated as seed data smuggled into DDL.
 */
export function hasDataMigrationMarker(sql: string): boolean {
  return DATA_MIGRATION_MARKER.test(sql);
}
