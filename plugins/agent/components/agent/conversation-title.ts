import type { Conversation } from './api';

export function conversationTitle(conversation: Conversation, fallback: string): string {
  return conversation.title.trim() || fallback;
}
