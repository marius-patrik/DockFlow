import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { conversations } from './conversations';

/**
 * Agent messages. `parts` is the AI SDK UIMessage parts array stored as
 * opaque jsonb so text/tool/reasoning parts round-trip without migrations.
 * `seq` is the per-conversation sequence (DB slice 4, #297): gapless from
 * the `conversations.last_seq` counter, allocated in the insert
 * transaction, NOT NULL since migration 0036 (legacy NULL rows were
 * backfilled gapless in id order by that migration; the runtime
 * backfill in server/agent/agent-seq.ts remains as the push-path
 * convergence for databases that predate it). History pages by keyset cursor on
 * (conversation_id, seq), never OFFSET. Serial PK is legacy
 * (database.md §12): `uuid_id` is the expand-phase UUIDv7
 * (migration 0021 backfills it from `created_at`; new rows mint it
 * app-side). The contract phase — NOT NULL, PK swap, serial drop —
 * lands only after dual-write is verified in production.
 */
export const agentMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    // Expand phase (row 9): parent-derived workspace, stamped from the
    // conversation by trigger; composite FK rides the NOT NULL flip.
    workspaceId: parentWorkspaceIdColumn(),
    seq: bigint('seq', { mode: 'number' }).notNull(),
    /** Client-minted id for idempotent send (§12); null for server rows. */
    clientId: text('client_id'),
    role: text('role').notNull(),
    parts: jsonb('parts').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('chat_messages_workspace_idx').on(table.workspaceId, table.conversationId),
    uniqueIndex('chat_messages_conversation_seq_idx').on(table.conversationId, table.seq),
    uniqueIndex('chat_messages_uuid_id_idx').on(table.uuidId),
    uniqueIndex('chat_messages_conversation_client_idx')
      .on(table.conversationId, table.clientId)
      .where(sql`${table.clientId} is not null`),
    check('chat_messages_seq_positive', sql`${table.seq} > 0`),
    schemaVersionCheck('chat_messages', table.schemaVersion),
    jsonbSizeCheck('chat_messages', table.parts, 'parts'),
  ],
);

export type AgentMessage = typeof agentMessages.$inferSelect;
