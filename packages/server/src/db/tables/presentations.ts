import { index, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Slide presentations, per user. `deck` is the SlideDeck model jsonb. */
export const presentations = appSchema.table(
  'presentations',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    deck: jsonb('deck').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('presentations_uuid_id_idx').on(table.uuidId),
    index('presentations_workspace_idx').on(table.workspaceId, table.userId),
    // (user, updated_at, id) desc: the keyset page order (§22);
    // pinned-first sorts on the deck JSON ahead of it.
    index('presentations_user_updated_idx').on(
      table.userId,
      table.updatedAt.desc(),
      table.id.desc(),
    ),
    schemaVersionCheck('presentations', table.schemaVersion),
    jsonbSizeCheck('presentations', table.deck, 'document'),
  ],
);

export type Presentation = typeof presentations.$inferSelect;
