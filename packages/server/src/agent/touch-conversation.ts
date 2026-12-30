import { eq } from 'drizzle-orm';
import { requireDb } from '../require-db';
import { conversationAutoTitle } from './conversation-auto-title';
import { conversations } from '../db/schema';
import type { Conversation } from '../db/tables/conversations';

/** Touch updatedAt, auto-titling from `parts` when the title is still empty. */
export async function touchConversation(
  conversation: Conversation,
  role: string,
  parts: unknown,
): Promise<void> {
  const db = requireDb();
  const title =
    !conversation.title && role === 'user' ? conversationAutoTitle(parts) : conversation.title;
  await db
    .update(conversations)
    .set({ updatedAt: new Date(), title })
    .where(eq(conversations.id, conversation.id));
}
