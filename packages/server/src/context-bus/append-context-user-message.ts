import { agentMessages, conversations } from '@dockflow/client/db/schema';
import type { ContextItem } from '@dockflow/client/lib/context-bus-core';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { allocateAgentSeqs, ensureAgentSeq } from '../agent/agent-seq';
import { requireDb } from '../procedure';

export async function appendContextUserMessage(
  conversationId: number,
  message: string,
  rendered: string,
  items: ContextItem[],
): Promise<number> {
  const db = requireDb();
  const text = rendered ? `${message}\n\n${rendered}` : message;
  const row = await db.transaction(async (tx) => {
    await ensureAgentSeq(tx, conversationId);
    const [seq] = await allocateAgentSeqs(tx, conversationId, 1);
    const [inserted] = await tx
      .insert(agentMessages)
      .values({
        conversationId,
        seq,
        role: 'user',
        parts: [
          { type: 'text', text },
          { type: 'data-context', data: { items } },
        ],
      })
      .returning({ id: agentMessages.id });
    return inserted;
  });
  if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
  return row.id;
}
