import { index, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** CAD designs, per user. `document` is the feature program
 * (.agents/requirements/fusion360-editor.md) as jsonb; geometry is derived by
 * the OCCT kernel on recompute, never stored. */
export const cadDesigns = appSchema.table(
  'cad_designs',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    document: jsonb('document').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('cad_designs_uuid_id_idx').on(table.uuidId),
    index('cad_designs_workspace_idx').on(table.workspaceId, table.userId),
    // (user, updated_at, id) desc: the keyset page order (§22).
    index('cad_designs_user_updated_idx').on(table.userId, table.updatedAt.desc(), table.id.desc()),
    schemaVersionCheck('cad_designs', table.schemaVersion),
    jsonbSizeCheck('cad_designs', table.document, 'document'),
  ],
);

export type CadDesignRow = typeof cadDesigns.$inferSelect;
