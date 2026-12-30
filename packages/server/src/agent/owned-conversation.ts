import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { conversations } from '../db/schema';
import type { Conversation } from '../db/tables/conversations';
import { requireDb } from '../require-db';

export async function ownedConversation(userId: string, id: number): Promise<Conversation> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .limit(1);
  if (!row) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Conversation ${id} not found` });
  }
  return row;
}
