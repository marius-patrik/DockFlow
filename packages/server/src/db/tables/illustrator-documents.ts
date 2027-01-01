import { index, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Illustrator artwork documents, per user. `document` is the scene
 * model (.agents/requirements/illustrator-editor.md §2) as jsonb. */
export const illustratorDocuments = appSchema.table(
  'illustrator_documents',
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
    uniqueIndex('illustrator_documents_uuid_id_idx').on(table.uuidId),
    index('illustrator_documents_workspace_idx').on(table.workspaceId, table.userId),
    // (user, updated_at, id) desc: the keyset page order (§22).
    index('illustrator_documents_user_updated_idx').on(
      table.userId,
      table.updatedAt.desc(),
      table.id.desc(),
    ),
    schemaVersionCheck('illustrator_documents', table.schemaVersion),
    jsonbSizeCheck('illustrator_documents', table.document, 'document'),
  ],
);

export type IllustratorDocument = typeof illustratorDocuments.$inferSelect;
