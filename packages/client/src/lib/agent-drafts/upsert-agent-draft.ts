import { AGENT_DRAFT_MAX_CHARS, type AgentDraftMap } from './agent-draft-types';
import { parseAgentDrafts } from './parse-agent-drafts';

/**
 * Set one conversation's draft. Empty or whitespace-only text
 * removes the entry — that is the send/cancel path, and it must
 * leave nothing behind that could resurrect as a draft. Returns a
 * new map; the input is never mutated.
 */
export function upsertAgentDraft(
  drafts: AgentDraftMap,
  draftId: string,
  text: string,
  now: number,
): AgentDraftMap {
  const next = { ...drafts };
  if (text.trim() === '') {
    delete next[draftId];
    return next;
  }
  next[draftId] = { text: text.slice(0, AGENT_DRAFT_MAX_CHARS), updatedAt: now };
  // Re-parse to enforce the entry cap (newest wins) in one place.
  return parseAgentDrafts(next);
}
