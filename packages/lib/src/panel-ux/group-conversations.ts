export interface GroupableConversation {
  kind: string;
  archivedAt?: string | null;
}

export interface ConversationGroups<T extends GroupableConversation> {
  chats: T[];
  agents: T[];
  archived: T[];
}

/**
 * Sidebar groups for Agent conversations: active chats, active agents,
 * and archived (either kind) collected last. The pinned Assistant is
 * rendered separately and never lands in a group, archived or not.
 * Active groups keep input order; archived sorts newest archive first
 * (ported from duplicate PR #793).
 */
export function groupConversations<T extends GroupableConversation>(
  conversations: T[],
): ConversationGroups<T> {
  const groups: ConversationGroups<T> = { chats: [], agents: [], archived: [] };
  for (const conversation of conversations) {
    if (conversation.kind === 'assistant') continue;
    if (conversation.archivedAt) groups.archived.push(conversation);
    else if (conversation.kind === 'acp') groups.agents.push(conversation);
    else groups.chats.push(conversation);
  }
  groups.archived.sort((a, b) => String(b.archivedAt).localeCompare(String(a.archivedAt)));
  return groups;
}
