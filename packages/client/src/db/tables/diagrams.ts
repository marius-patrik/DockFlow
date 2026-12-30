import { index, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Saved Mermaid diagrams, per user. Serial PK is legacy
 * (database.md §12): `uuid_id` is the expand-phase UUIDv7
 * (migration 0023 backfills it from `created_at`; new rows mint it
 * app-side). Contract — NOT NULL, PK swap, serial drop — lands only
 * after dual-write is verified in production. */
export const diagrams = pgTable(
  'diagrams',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('diagrams_uuid_id_idx').on(table.uuidId),
    index('diagrams_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('diagrams', table.workspaceId),
    // (user, updated_at, id) desc: the keyset page order (§22).
    index('diagrams_user_updated_idx').on(table.userId, table.updatedAt.desc(), table.id.desc()),
  ],
);

export type Diagram = typeof diagrams.$inferSelect;
