import { agentMessages, conversations } from '@dockflow/client/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { AgentCursors, AgentTx } from './agent-seq';
import { lockConversation } from './agent-seq-lock-conversation';
import { legacySeqBackfillSql } from './legacy-seq-backfill-sql';
import { unreadCount } from './unread-count';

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
