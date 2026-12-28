import type { Conversation } from '../../db/schema';
import type { ConversationKind } from './conversation-kind';

export function serializeConversation(row: Conversation) {
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    // Legacy rows used kind 'percy' before the assistant generalisation.
    kind: (row.kind === 'percy' ? 'assistant' : row.kind) as ConversationKind,
    agentId: row.agentId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
