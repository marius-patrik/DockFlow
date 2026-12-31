import { sql } from 'drizzle-orm';
import { check, index, jsonb, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { recordVersionCheck, recordVersionColumn } from '../record-version';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { workspaces } from '../workspace-schema';

/**
 * Shared-workspace setting defaults as per-key rows (database.md §1,
 * PLAN row 20): the workspace-scoped sibling of `user_settings`.
 * Members read the defaults, owner/admin write them
 * (`settings.workspaceGet`/`workspaceSave`); a member's own
 * `user_settings` row for the same key wins over the workspace
 * default at resolve time (`settings.resolve`).
 */
export const workspaceSettings = appSchema.table(
  'workspace_settings',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    value: jsonb('value').notNull(),
    schemaVersion: schemaVersionColumn(),
    /** Per-key optimistic-concurrency counter (§10), incremented per change. */
    version: recordVersionColumn(),
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.key] }),
    index('workspace_settings_updated_by_idx').on(table.updatedBy),
    check('workspace_settings_key_length', sql`length(${table.key}) <= 512`),
    schemaVersionCheck('workspace_settings', table.schemaVersion),
    recordVersionCheck('workspace_settings', table.version),
    jsonbSizeCheck('workspace_settings', table.value, 'metadata'),
  ],
);

export type WorkspaceSettings = typeof workspaceSettings.$inferSelect;
export type NewWorkspaceSettings = typeof workspaceSettings.$inferInsert;
