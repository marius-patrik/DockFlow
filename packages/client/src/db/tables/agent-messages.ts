import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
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
import { conversations } from './conversations';

/**
 * Agent messages. `parts` is the AI SDK UIMessage parts array stored as
 * opaque jsonb so text/tool/reasoning parts round-trip without migrations.
 * `seq` is the per-conversation sequence (DB slice 4, #297): gapless from
 * the `conversations.last_seq` counter, allocated in the insert
 * transaction. Nullable only for rows predating the column — they are
 * backfilled in id order on first access (see server/agent/agent-seq.ts),
 * after which every row carries a seq. History pages by keyset cursor on
 * (conversation_id, seq), never OFFSET.
 */
export const agentMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    seq: bigint('seq', { mode: 'number' }),
    /** Client-minted id for idempotent send (§12); null for server rows. */
    clientId: text('client_id'),
    role: text('role').notNull(),
    parts: jsonb('parts').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chat_messages_conversation_seq_idx').on(table.conversationId, table.seq),
    uniqueIndex('chat_messages_conversation_client_idx')
      .on(table.conversationId, table.clientId)
      .where(sql`${table.clientId} is not null`),
    check('chat_messages_seq_positive', sql`${table.seq} is null or ${table.seq} > 0`),
    schemaVersionCheck('chat_messages', table.schemaVersion),
    jsonbSizeCheck('chat_messages', table.parts, 'parts'),
  ],
);

export type AgentMessage = typeof agentMessages.$inferSelect;
