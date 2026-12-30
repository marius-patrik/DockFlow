import { sql } from 'drizzle-orm';
import { check, jsonb, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { recordVersionCheck, recordVersionColumn } from '../record-version';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';

/**
 * Per-account settings as per-key rows (database.md §1, PLAN row 20):
 * one row per (user, setting key) instead of one opaque blob per user,
 * so a save rewrites only the keys that changed, each key carries its
 * own optimistic `version`, and a single key is readable/writable
 * without loading the whole object. The settings API still speaks the
 * flat key/value object the client renders from `settings.yaml`; the
 * object is assembled from these rows server-side
 * (`packages/server/src/settings-rows.ts`). `workspace_settings` is
 * the shared-workspace-defaults sibling.
 */
export const userSettings = appSchema.table(
  'user_settings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    value: jsonb('value').notNull(),
    schemaVersion: schemaVersionColumn(),
    /** Per-key optimistic-concurrency counter (§10), incremented per change. */
    version: recordVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.key] }),
    check('user_settings_key_length', sql`length(${table.key}) <= 512`),
    schemaVersionCheck('user_settings', table.schemaVersion),
    recordVersionCheck('user_settings', table.version),
    jsonbSizeCheck('user_settings', table.value, 'metadata'),
  ],
);

export type UserSettings = typeof userSettings.$inferSelect;
export type NewUserSettings = typeof userSettings.$inferInsert;
