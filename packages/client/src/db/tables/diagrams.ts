import { index, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Saved Mermaid diagrams, per user. */
export const diagrams = pgTable(
  'diagrams',
  {
    id: serial('id').primaryKey(),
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
    index('diagrams_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('diagrams', table.workspaceId),
    index('diagrams_user_updated_idx').on(table.userId, table.updatedAt),
  ],
);

export type Diagram = typeof diagrams.$inferSelect;
