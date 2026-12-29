import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';

/**
 * One saved Dockview layout per user. `data` is the opaque JSON blob the
 * client produces (Dockview `api.toJSON()` wrapped with a version), stored
 * as-is so the layout format can evolve without migrations.
 */
export const layouts = pgTable(
  'layouts',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    schemaVersionCheck('layouts', table.schemaVersion),
    jsonbSizeCheck('layouts', table.data, 'list'),
  ],
);

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;
