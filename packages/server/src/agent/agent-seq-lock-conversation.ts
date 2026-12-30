import { conversations } from '@dockflow/client/db/schema';
import { eq } from 'drizzle-orm';
import type { AgentCursors, AgentTx } from './agent-seq';
import { unreadCount } from './unread-count';

export async function lockConversation(tx: AgentTx, conversationId: number): Promise<AgentCursors> {
  const [row] = await tx
    .select({ lastSeq: conversations.lastSeq, lastReadSeq: conversations.lastReadSeq })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .for('update')
    .limit(1);
  if (!row) return { lastSeq: 0, lastReadSeq: 0, unreadCount: 0 };
  return { ...row, unreadCount: unreadCount(row.lastSeq, row.lastReadSeq) };
}
