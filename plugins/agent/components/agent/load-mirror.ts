import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { type AgentMirror, EMPTY_MIRROR, MIRROR_KEY } from './api';

export function loadMirror(): AgentMirror {
  try {
    const raw = readScopedMirror(MIRROR_KEY);
    if (!raw) return EMPTY_MIRROR;
    const parsed = JSON.parse(raw) as Partial<AgentMirror>;
    return {
      // Mirrors written before #297 lack the seq/cursor fields.
      conversations: Array.isArray(parsed.conversations)
        ? parsed.conversations.map((conversation) => ({
            ...conversation,
            lastSeq: conversation.lastSeq ?? 0,
            lastReadSeq: conversation.lastReadSeq ?? 0,
            unreadCount: conversation.unreadCount ?? 0,
            archivedAt: conversation.archivedAt ?? null,
          }))
        : [],
      selectedId: typeof parsed.selectedId === 'number' ? parsed.selectedId : null,
      model: typeof parsed.model === 'string' ? parsed.model : '',
      messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
    };
  } catch {
    return EMPTY_MIRROR;
  }
}
