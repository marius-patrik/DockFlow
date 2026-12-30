import type { AgentDraftStorage } from './agent-draft-storage';
import { defaultStorage } from './agent-draft-storage-default-storage';
import type { AgentDraftMap } from './agent-draft-types';
import { agentDraftsStorageKey } from './agent-drafts-storage-key';

/** Persist the draft map; quota/private-mode failures are silent. */
export function saveAgentDrafts(
  drafts: AgentDraftMap,
  storage: AgentDraftStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (Object.keys(drafts).length === 0) {
      storage.removeItem(agentDraftsStorageKey());
    } else {
      storage.setItem(agentDraftsStorageKey(), JSON.stringify(drafts));
    }
  } catch {
    // A draft is a convenience, never a crash.
  }
}
