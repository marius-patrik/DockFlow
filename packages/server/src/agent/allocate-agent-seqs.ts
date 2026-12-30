import { conversations } from '@dockflow/client/db/schema';
import { eq, sql } from 'drizzle-orm';
import type { AgentTx } from './agent-seq';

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
