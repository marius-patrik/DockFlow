import { CHAT_DRAFT_MAX_CHARS, type ChatDraftMap } from './chat-draft-types';
import { parseChatDrafts } from './parse-chat-drafts';

/**
 * Set one conversation's draft. Empty or whitespace-only text
 * removes the entry — that is the send/cancel path, and it must
 * leave nothing behind that could resurrect as a draft. Returns a
 * new map; the input is never mutated.
 */
export function upsertChatDraft(
  drafts: ChatDraftMap,
  draftId: string,
  text: string,
  now: number,
): ChatDraftMap {
  const next = { ...drafts };
  if (text.trim() === '') {
    delete next[draftId];
    return next;
  }
  next[draftId] = { text: text.slice(0, CHAT_DRAFT_MAX_CHARS), updatedAt: now };
  // Re-parse to enforce the entry cap (newest wins) in one place.
  return parseChatDrafts(next);
}
