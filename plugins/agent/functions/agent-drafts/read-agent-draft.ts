import type { AgentDraftStorage } from './agent-draft-storage';
import { defaultStorage } from './agent-draft-storage-default-storage';
import { loadAgentDrafts } from './load-agent-drafts';

/** The saved draft text for one conversation ('' when none). */
export function readAgentDraft(
  draftId: string,
  storage: AgentDraftStorage | null = defaultStorage(),
): string {
  return loadAgentDrafts(storage)[draftId]?.text ?? '';
}
