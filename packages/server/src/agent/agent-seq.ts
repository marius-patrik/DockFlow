import { agentMessages, conversations } from '@dockflow/client/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { requireDb } from '../procedure';

/**
 * Per-conversation message sequence + owner read cursor (DB slice 4, #297).
 *
 * `chat_messages.seq` is gapless per conversation, allocated from the
 * `conversations.last_seq` counter inside the insert transaction while
 * holding the conversation row lock — so seq order equals commit order
 * and a read cursor can never skip a message that was assigned an id
 * before commit (the global-serial cursor-skip risk). History pages by
 * keyset cursor on seq, never OFFSET.
 *
 * Rows predating the seq column carry NULL; they are backfilled in id
 * order on first access (migration-on-read) and counted as already read,
 * so introducing the cursor does not mark all history unread.
 */

type Db = ReturnType<typeof requireDb>;
export type AgentTx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface AgentCursors {
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
}

export function unreadCount(lastSeq: number, lastReadSeq: number): number {
  return Math.max(0, lastSeq - lastReadSeq);
}

/** Read cursor only moves forward and never past the last allocated seq. */
export function clampReadSeq(requested: number, cursors: AgentCursors): number {
  return Math.min(Math.max(requested, cursors.lastReadSeq), cursors.lastSeq);
}

export interface AgentPage<T extends { seq: number | null }> {
  messages: T[];
  /** Pass as `beforeSeq` for the next older page; null when exhausted. */
  nextBeforeSeq: number | null;
  /** Pass as `afterSeq` for the next newer page; null when exhausted. */
  nextAfterSeq: number | null;
  hasMore: boolean;
}

/**
 * Trim a `limit + 1` keyset fetch (in fetch order) to one page in
 * ascending seq order, deriving the continuation cursor from the extra
 * row's presence. `direction` is the fetch direction: 'desc' pages
 * backwards through history, 'asc' catches up forwards.
 */
export function agentPage<T extends { seq: number | null }>(
  fetched: T[],
  limit: number,
  direction: 'asc' | 'desc',
): AgentPage<T> {
  const hasMore = fetched.length > limit;
  const page = hasMore ? fetched.slice(0, limit) : fetched;
  const messages = direction === 'desc' ? [...page].reverse() : page;
  const first = messages[0]?.seq ?? null;
  const last = messages[messages.length - 1]?.seq ?? null;
  return {
    messages,
    nextBeforeSeq: direction === 'desc' && hasMore ? first : null,
    nextAfterSeq: direction === 'asc' && hasMore ? last : null,
    hasMore,
  };
}

async function lockConversation(tx: AgentTx, conversationId: number): Promise<AgentCursors> {
  const [row] = await tx
    .select({ lastSeq: conversations.lastSeq, lastReadSeq: conversations.lastReadSeq })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .for('update')
    .limit(1);
  if (!row) return { lastSeq: 0, lastReadSeq: 0, unreadCount: 0 };
  return { ...row, unreadCount: unreadCount(row.lastSeq, row.lastReadSeq) };
}

/**
 * Legacy NULL-seq backfill statement. The table reference goes through
 * the Drizzle table object so the SQL always names the real table
 * (`chat_messages`) — a hand-written name drifted once and broke
 * backfill for every pre-seq conversation.
 */
export function legacySeqBackfillSql(conversationId: number) {
  return sql`
    update ${agentMessages} as m
    set seq = c.last_seq + ranked.rn
    from conversations as c,
      (select id, row_number() over (order by id) as rn
       from ${agentMessages}
       where conversation_id = ${conversationId} and seq is null) as ranked
    where m.id = ranked.id and c.id = ${conversationId}
  `;
}

/**
 * Backfill NULL-seq (pre-slice) rows in id order, continuing from the
 * counter, and mark that legacy history read. Caller must hold the
 * conversation row lock (see ensureAgentSeq). Returns fresh cursors.
 */
async function backfillLegacySeq(tx: AgentTx, conversationId: number): Promise<AgentCursors> {
  const [legacy] = await tx
    .select({ id: agentMessages.id })
    .from(agentMessages)
    .where(and(eq(agentMessages.conversationId, conversationId), isNull(agentMessages.seq)))
    .limit(1);
  if (!legacy) return lockConversation(tx, conversationId);
  await tx.execute(legacySeqBackfillSql(conversationId));
  const [row] = await tx
    .update(conversations)
    .set({
      lastSeq: sql`(select coalesce(max(seq), 0) from ${agentMessages} where conversation_id = ${conversationId})`,
      // Legacy history predates the cursor; count it as read.
      lastReadSeq: sql`(select coalesce(max(seq), 0) from ${agentMessages} where conversation_id = ${conversationId})`,
    })
    .where(eq(conversations.id, conversationId))
    .returning({ lastSeq: conversations.lastSeq, lastReadSeq: conversations.lastReadSeq });
  const cursors = row ?? { lastSeq: 0, lastReadSeq: 0 };
  // Legacy history counts as read for the owner participant too.
  await tx.execute(sql`
    insert into conversation_participants
      (conversation_id, user_id, workspace_id, role, last_read_seq)
    select id, user_id, workspace_id, 'owner', last_read_seq
    from conversations where id = ${conversationId}
    on conflict (conversation_id, user_id) do update
      set last_read_seq = greatest(
        conversation_participants.last_read_seq, excluded.last_read_seq)
  `);
  return { ...cursors, unreadCount: unreadCount(cursors.lastSeq, cursors.lastReadSeq) };
}

/**
 * Lock the conversation row and backfill any legacy NULL seqs. Every
 * seq-allocating or cursor-moving write runs this first inside its
 * transaction, serializing allocation per conversation.
 */
export async function ensureAgentSeq(tx: AgentTx, conversationId: number): Promise<AgentCursors> {
  await lockConversation(tx, conversationId);
  return backfillLegacySeq(tx, conversationId);
}

/** True when pre-slice NULL-seq rows still need the backfill. */
export async function hasLegacySeq(db: Db, conversationId: number): Promise<boolean> {
  const [legacy] = await db
    .select({ id: agentMessages.id })
    .from(agentMessages)
    .where(and(eq(agentMessages.conversationId, conversationId), isNull(agentMessages.seq)))
    .limit(1);
  return legacy !== undefined;
}

/**
 * Allocate `count` consecutive seqs. Must run inside a transaction after
 * ensureAgentSeq (row lock held), so concurrent appends cannot interleave
 * or duplicate. Returns the allocated seqs in order.
 */
export async function allocateAgentSeqs(
  tx: AgentTx,
  conversationId: number,
  count: number,
): Promise<number[]> {
  if (count <= 0) return [];
  const [row] = await tx
    .update(conversations)
    .set({ lastSeq: sql`${conversations.lastSeq} + ${count}` })
    .where(eq(conversations.id, conversationId))
    .returning({ lastSeq: conversations.lastSeq });
  const last = row?.lastSeq ?? count;
  return Array.from({ length: count }, (_, i) => last - count + 1 + i);
}

/** Allocate the next single seq; the return is always a real seq. */
export async function allocateAgentSeq(tx: AgentTx, conversationId: number): Promise<number> {
  const [seq] = await allocateAgentSeqs(tx, conversationId, 1);
  if (seq === undefined)
    throw new Error(`seq allocation returned nothing for conversation ${conversationId}`);
  return seq;
}
