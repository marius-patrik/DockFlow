import { index, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { recordVersionCheck, recordVersionColumn } from '../record-version';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { workspaceIdColumn } from '../workspace-id-column';

/**
 * One saved Dockview layout per user. `data` is the opaque JSON blob the
 * client produces (Dockview `api.toJSON()` wrapped with a version), stored
 * as-is so the layout format can evolve without migrations.
 */
export const layouts = appSchema.table(
  'layouts',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    /** Optimistic-concurrency counter (§10), incremented per save. */
    version: recordVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('layouts_workspace_idx').on(table.workspaceId, table.userId),
    schemaVersionCheck('layouts', table.schemaVersion),
    recordVersionCheck('layouts', table.version),
    jsonbSizeCheck('layouts', table.data, 'list'),
  ],
);

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;
