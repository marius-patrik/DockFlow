import type { Conversation } from '@dockflow/client/db/schema';
import type { ConversationKind } from './conversation-kind';

export function serializeConversation(row: Conversation) {
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    // Legacy rows used kind 'percy' before the assistant generalisation.
    kind: (row.kind === 'percy'
      ? 'assistant'
      : row.kind === 'chat'
        ? 'agent'
        : row.kind) as ConversationKind,
    agentId: row.agentId,
    lastSeq: row.lastSeq,
    lastReadSeq: row.lastReadSeq,
    unreadCount: Math.max(0, row.lastSeq - row.lastReadSeq),
    archivedAt: row.archivedAt?.toISOString() ?? null,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
