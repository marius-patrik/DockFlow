import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import type { AgentDraftStorage } from './agent-draft-storage';
import { defaultStorage } from './agent-draft-storage-default-storage';
import type { AgentDraftMap } from './agent-draft-types';
import { agentDraftsStorageKey } from './agent-drafts-storage-key';
import { parseAgentDrafts } from './parse-agent-drafts';

/** Load the current account's drafts; any failure reads as none. */
export function loadAgentDrafts(
  storage: AgentDraftStorage | null = defaultStorage(),
): AgentDraftMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(agentDraftsStorageKey());
    return raw === null ? {} : parseAgentDrafts(JSON.parse(raw) as unknown);
  } catch (error) {
    reportCaughtError('load agent drafts', error);
    return {};
  }
}
