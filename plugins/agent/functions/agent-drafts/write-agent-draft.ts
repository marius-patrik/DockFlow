import type { AgentDraftStorage } from './agent-draft-storage';
import { defaultStorage } from './agent-draft-storage-default-storage';
import { loadAgentDrafts } from './load-agent-drafts';
import { saveAgentDrafts } from './save-agent-drafts';
import { upsertAgentDraft } from './upsert-agent-draft';

/**
 * Read-modify-write one draft against storage, so two composers
 * (or a composer and a stale closure) cannot clobber each other's
 * entries. Returns the text now stored for `draftId` ('' if none).
 */
export function writeAgentDraft(
  draftId: string,
  text: string,
  now: number = Date.now(),
  storage: AgentDraftStorage | null = defaultStorage(),
): string {
  const next = upsertAgentDraft(loadAgentDrafts(storage), draftId, text, now);
  saveAgentDrafts(next, storage);
  return next[draftId]?.text ?? '';
}
