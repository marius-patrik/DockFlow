import { jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { recordVersionCheck, recordVersionColumn } from '../record-version';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';

/**
 * Per-user settings values (flat key/value JSON produced by the settings
 * panel from the `settings.yaml` schema at the project root). Stored as
 * opaque jsonb so the schema can evolve without migrations.
 */
export const userSettings = appSchema.table(
  'user_settings',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    /** Optimistic-concurrency counter (§10), incremented per save. */
    version: recordVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    schemaVersionCheck('user_settings', table.schemaVersion),
    recordVersionCheck('user_settings', table.version),
    jsonbSizeCheck('user_settings', table.data, 'metadata'),
  ],
);

export type UserSettings = typeof userSettings.$inferSelect;
