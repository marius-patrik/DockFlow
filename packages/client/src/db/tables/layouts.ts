import { sql } from 'drizzle-orm';
import { check, index, jsonb, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { recordVersionCheck, recordVersionColumn } from '../record-version';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7PrimaryKey } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Name of the layout the shell syncs by default (the pre-named-rows blob). */
export const DEFAULT_LAYOUT_NAME = 'Default';

/**
 * Named layouts (database.md §1, PLAN row 20):
 * `layouts(id, user_id, workspace_id, name, state, schema_version,
 * version)` — one row per named layout instead of one blob per user,
 * so an account keeps several Dockview arrangements and switches by
 * name/id. `state` is the opaque JSON the client produces (Dockview
 * `api.toJSON()` wrapped with a version). Names are unique per
 * account case-insensitively; the shell's default sync reads/writes
 * the `Default` row, preserving the pre-existing get/save contract.
 */
export const layouts = appSchema.table(
  'layouts',
  {
    id: uuidv7PrimaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull().default(DEFAULT_LAYOUT_NAME),
    state: jsonb('state').notNull(),
    schemaVersion: schemaVersionColumn(),
    /** Optimistic-concurrency counter (§10), incremented per save. */
    version: recordVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('layouts_user_name_lower_idx').on(table.userId, sql`lower(${table.name})`),
    index('layouts_workspace_idx').on(table.workspaceId, table.userId),
    check(
      'layouts_name_nonempty',
      sql`length(btrim(${table.name})) > 0 and length(${table.name}) <= 120 and ${table.name} = btrim(${table.name})`,
    ),
    schemaVersionCheck('layouts', table.schemaVersion),
    recordVersionCheck('layouts', table.version),
    jsonbSizeCheck('layouts', table.state, 'list'),
  ],
);

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;
