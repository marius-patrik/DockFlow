import { index, jsonb, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { nodes } from '../nodes-schema';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Sheet workbooks, per user. `workbook` is the SheetWorkbook snapshot
 * (.agents/requirements/sheet-app.md) as jsonb; calculation/xlsx run server-side. */
export const sheetWorkbooks = appSchema.table(
  'sheet_workbooks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    /** Unified node identity (rows 12–13); filled in the save
     * transaction, reconciled by maintenance for older rows. */
    nodeId: uuid('node_id').references(() => nodes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    workbook: jsonb('workbook').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('sheet_workbooks_uuid_id_idx').on(table.uuidId),
    index('sheet_workbooks_workspace_idx').on(table.workspaceId, table.userId),
    // (user, updated_at, id) desc: the keyset page order (§22).
    index('sheet_workbooks_user_updated_idx').on(
      table.userId,
      table.updatedAt.desc(),
      table.id.desc(),
    ),
    uniqueIndex('sheet_workbooks_node_idx').on(table.nodeId),
    schemaVersionCheck('sheet_workbooks', table.schemaVersion),
    jsonbSizeCheck('sheet_workbooks', table.workbook, 'document'),
  ],
);

export type SheetWorkbookRow = typeof sheetWorkbooks.$inferSelect;
