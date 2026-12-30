import { databaseConnectionProcedures } from './database/connection-procedures';
import { databaseExportScheduleProcedures } from './database/export-schedule-procedures';
import { databaseInspectionProcedures } from './database/inspection-procedures';
import { databaseObservabilityProcedure } from './database/observability-procedure';
import { databaseQueryProcedure } from './database/query-procedure';
import { databaseRoleHealthProcedure } from './database/role-health-procedure';
import { databaseRowProcedures } from './database/row-procedures';
import { databaseSchemaProcedures } from './database/schema-procedures';
import { t } from './procedure';

export { INTERNAL_TABLES } from './database/internal-tables';
export { isInternalTable } from './database/is-internal-table';

/**
 * Database client backend: built-in Dockflow Postgres plus saved
 * Postgres/MySQL/SQLite connections (see db-drivers.ts). Every procedure
 * takes an optional connectionId; null/absent = built-in database.
 * Implementation lives one function per file in `./database/`; this
 * path is the migration barrel, so importers are untouched.
 */
export const databaseRouter = t.router({
  connections: databaseConnectionProcedures,
  ...databaseInspectionProcedures,
  ...databaseRowProcedures,
  ...databaseExportScheduleProcedures,
  ...databaseSchemaProcedures,
  ...databaseQueryProcedure,
  ...databaseRoleHealthProcedure,
  ...databaseObservabilityProcedure,
});
