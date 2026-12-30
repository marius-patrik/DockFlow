import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7PrimaryKey } from '../uuidv7';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { conversations } from './conversations';

/**
 * Agent messages. `parts` is the AI SDK UIMessage parts array stored as
 * opaque jsonb so text/tool/reasoning parts round-trip without migrations.
 * `seq` is the per-conversation sequence (DB slice 4, #297): gapless from
 * the `conversations.last_seq` counter, allocated in the insert
 * transaction, NOT NULL since migration 0037. History pages by keyset
 * cursor on (conversation_id, seq), never OFFSET.
 *
 * Identity (database.md §12 contract): `id` is a UUIDv7 primary key
 * minted app-side (expand `uuid_id` in migration 0022, PK swap in the
 * chat sender contract migration), so message ids are safe in
 * API/MCP surfaces. `sender_id` is the authenticated actor who
 * persisted the message — the conversation owner for user rows and
 * for assistant/tool transcript rows the owner's client stores — set
 * server-side from the session, never from client input, and
 * backfilled from `conversations.user_id` for legacy rows.
 * `client_id` is the client-minted UUIDv7 send id; the partial
 * `UNIQUE(sender_id, client_id)` makes a retried send idempotent
 * (the append path returns the existing row without allocating a
 * new seq). Server-minted rows (branch copies, backup import,
 * context-bus) carry no `client_id`.
 */
export const agentMessages = appSchema.table(
  'chat_messages',
  {
    id: uuidv7PrimaryKey(),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    // Expand phase (row 9): parent-derived workspace, stamped from the
    // conversation by trigger; composite FK rides the NOT NULL flip.
    workspaceId: parentWorkspaceIdColumn(),
    senderId: text('sender_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    seq: bigint('seq', { mode: 'number' }).notNull(),
    /** Client-minted UUIDv7 id for idempotent send (§12); null for server rows. */
    clientId: text('client_id'),
    role: text('role').notNull(),
    parts: jsonb('parts').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('chat_messages_workspace_idx').on(table.workspaceId, table.conversationId),
    index('chat_messages_sender_idx').on(table.senderId, table.conversationId),
    uniqueIndex('chat_messages_conversation_seq_idx').on(table.conversationId, table.seq),
    uniqueIndex('chat_messages_sender_client_idx')
      .on(table.senderId, table.clientId)
      .where(sql`${table.clientId} is not null`),
    check('chat_messages_seq_positive', sql`${table.seq} > 0`),
    schemaVersionCheck('chat_messages', table.schemaVersion),
    jsonbSizeCheck('chat_messages', table.parts, 'parts'),
  ],
);

export type AgentMessage = typeof agentMessages.$inferSelect;
