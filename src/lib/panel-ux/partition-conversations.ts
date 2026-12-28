export interface ArchivableConversation {
  kind: string;
  archivedAt?: string | null;
}

export interface ConversationGroups<T extends ArchivableConversation> {
  chats: T[];
  agents: T[];
  archived: T[];
}

/**
 * Sidebar groups for the Agent panel: active chats and agents stay in
 * their groups; archived conversations of either kind collect under
 * Archived (newest archive first). The pinned Assistant never archives.
 */
export function partitionConversations<T extends ArchivableConversation>(
  conversations: T[],
): ConversationGroups<T> {
  const chats: T[] = [];
  const agents: T[] = [];
  const archived: T[] = [];
  for (const conversation of conversations) {
    if (conversation.archivedAt && conversation.kind !== 'assistant') {
      archived.push(conversation);
    } else if (conversation.kind === 'chat') {
      chats.push(conversation);
    } else if (conversation.kind === 'acp') {
      agents.push(conversation);
    }
  }
  archived.sort((a, b) => String(b.archivedAt).localeCompare(String(a.archivedAt)));
  return { chats, agents, archived };
}
