import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/**
 * Agent conversations for the Agent panel. `kind` is 'chat' (LiteLLM gateway),
 * 'acp' (coding agent over the Agent Client Protocol, `agentId` = preset id)
 * or 'assistant' (file bridge to Assistant). `model` is the LiteLLM model name for
 * kind 'chat'. Title starts empty and is auto-filled from the first user
 * message when the client does not set one.
 */
export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    title: text('title').notNull().default(''),
    model: text('model'),
    kind: text('kind').notNull().default('chat'),
    agentId: text('agent_id'),
    // Per-conversation message sequence counter (DB slice 4, #297): the
    // last `chat_messages.seq` handed out. Allocated inside the insert
    // transaction under this row's lock, so seq order is commit order —
    // a global serial is assigned at insert and can land below an
    // already-advanced read cursor (cursor-skip).
    lastSeq: bigint('last_seq', { mode: 'number' }).notNull().default(0),
    // Owner read cursor: highest seq the owner has read. Unread =
    // lastSeq - lastReadSeq. Monotonic; clamped to lastSeq on write.
    lastReadSeq: bigint('last_read_seq', { mode: 'number' }).notNull().default(0),
    // Archived conversations leave the active sidebar groups and collect
    // under Archived; null = active. The pinned Assistant never archives.
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    // Chat trash (§12): deleted conversations soft-delete here and
    // stay restorable until the trash retention purge; null = live.
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('conversations_uuid_id_idx').on(table.uuidId),
    // Sidebar list (live) and trash list are disjoint hot subsets (§6).
    index('conversations_user_updated_idx')
      .on(table.userId, table.updatedAt, table.id)
      .where(sql`${table.deletedAt} is null`),
    index('conversations_user_trash_idx')
      .on(table.userId, table.deletedAt, table.id)
      .where(sql`${table.deletedAt} is not null`),
    check(
      'conversations_kind',
      sql`${table.kind} in ('agent', 'acp', 'assistant', 'chat', 'percy')`,
    ),
    index('conversations_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('conversations', table.workspaceId),
    check(
      'conversations_seq_cursor_range',
      sql`${table.lastSeq} >= 0 and ${table.lastReadSeq} >= 0 and ${table.lastReadSeq} <= ${table.lastSeq}`,
    ),
  ],
);

export type Conversation = typeof conversations.$inferSelect;
