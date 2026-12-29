import { index, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';

/** CAD designs, per user. `document` is the feature program
 * (.agents/notes/plans/fusion360-editor.md) as jsonb; geometry is derived by
 * the OCCT kernel on recompute, never stored. */
export const cadDesigns = pgTable(
  'cad_designs',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    document: jsonb('document').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('cad_designs_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('cad_designs', table.schemaVersion),
  ],
);

export type CadDesignRow = typeof cadDesigns.$inferSelect;
