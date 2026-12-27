import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { chatMessages, conversations } from '../../db/schema';
import type { ContextItem } from '../../lib/context-bus-core';
import { requireDb } from '../procedure';

export async function appendContextUserMessage(
  conversationId: number,
  message: string,
  rendered: string,
  items: ContextItem[],
): Promise<number> {
  const db = requireDb();
  const text = rendered ? `${message}\n\n${rendered}` : message;
  const [row] = await db
    .insert(chatMessages)
    .values({
      conversationId,
      role: 'user',
      parts: [
        { type: 'text', text },
        { type: 'data-context', data: { items } },
      ],
    })
    .returning({ id: chatMessages.id });
  if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
  return row.id;
}
