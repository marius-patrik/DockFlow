import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { blobs } from '../blob-schema';
import { uuidv7PrimaryKey } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';
import { dbConnections } from './db-connections';

/**
 * Server-side scheduled whole-table exports (PLAN row 55): one
 * schedule per account/connection/schema/table/format, run by the
 * server export runner (`packages/server/src/database/export-schedules/`)
 * whether or not the table is open. The latest successful export's
 * bytes live in the blob store; `last_blob_sha` is the catalogue
 * reference the owner downloads through `db.exportScheduleDownload`
 * (and the reference blob GC counts). A failed run records
 * `last_status='error'` + `last_error` and does not advance
 * `last_run_at`, so the next runner tick retries the same due slot.
 *
 * `workspace_id` is stamped explicitly by the writer from the
 * owner's personal workspace (plus a stamp trigger in the creating
 * migration for other writers); the backfill registry SQL is
 * carried verbatim by applied migrations, so new tables stamp
 * explicitly instead of joining that registry.
 */
export const dbExportSchedules = pgTable(
  'db_export_schedules',
  {
    id: uuidv7PrimaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    connectionId: integer('connection_id').references(() => dbConnections.id, {
      onDelete: 'cascade',
    }),
    schemaName: text('schema_name').notNull(),
    tableName: text('table_name').notNull(),
    format: text('format').notNull(),
    intervalHours: integer('interval_hours').notNull(),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }),
    lastStatus: text('last_status'),
    lastError: text('last_error'),
    lastRowCount: integer('last_row_count'),
    lastFileName: text('last_file_name'),
    lastBlobSha: text('last_blob_sha').references(() => blobs.sha256, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('db_export_schedules_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('db_export_schedules', table.workspaceId),
    index('db_export_schedules_user_idx').on(table.userId),
    index('db_export_schedules_connection_idx').on(table.connectionId),
    index('db_export_schedules_blob_idx').on(table.lastBlobSha),
    uniqueIndex('db_export_schedules_unique_idx').on(
      table.userId,
      table.schemaName,
      table.tableName,
      table.format,
      table.connectionId,
    ),
    check('db_export_schedules_format', sql`${table.format} in ('csv', 'json')`),
    check('db_export_schedules_interval', sql`${table.intervalHours} in (1, 24, 168)`),
    check(
      'db_export_schedules_last_status',
      sql`${table.lastStatus} is null or ${table.lastStatus} in ('ok', 'error', 'running')`,
    ),
  ],
);

export type DbExportSchedule = typeof dbExportSchedules.$inferSelect;
