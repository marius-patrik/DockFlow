import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { workspaces } from '../workspace-schema';
import { conversations } from './conversations';

/**
 * Conversation participants (database.md §1): who is in a conversation,
 * with their own role, read cursor and mute flag. The conversation row
 * keeps the owner's cursor as a synced projection for list/serialize
 * reads; the participant row is the per-user truth, so a second
 * participant's cursor/mute never moves the owner's. Owner rows are
 * backfilled by migration 0052 and ensured by every conversation
 * writer (`packages/server/src/conversation-participants.ts`).
 * `workspace_id` is the conversation's workspace, carried explicitly
 * (NOT NULL from birth) so the row is tenant-scoped and
 * composite-FK-ready like `chat_messages`.
 */
export const CONVERSATION_PARTICIPANT_ROLES = ['owner', 'member'] as const;
export type ConversationParticipantRole = (typeof CONVERSATION_PARTICIPANT_ROLES)[number];

export const conversationParticipants = appSchema.table(
  'conversation_participants',
  {
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    /** Highest seq this participant has read; monotonic, clamped on write. */
    lastReadSeq: bigint('last_read_seq', { mode: 'number' }).notNull().default(0),
    muted: boolean('muted').notNull().default(false),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.userId] }),
    index('conversation_participants_user_idx').on(table.userId, table.conversationId),
    index('conversation_participants_workspace_idx').on(table.workspaceId, table.userId),
    check('conversation_participants_role', sql`${table.role} in ('owner', 'member')`),
    check('conversation_participants_read_seq_nonnegative', sql`${table.lastReadSeq} >= 0`),
  ],
);

export type ConversationParticipant = typeof conversationParticipants.$inferSelect;
