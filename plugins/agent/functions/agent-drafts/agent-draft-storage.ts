import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { AGENT_DRAFTS_STORAGE_KEY, type AgentDraftMap } from './agent-draft-types';
import { parseAgentDrafts } from './parse-agent-drafts';
import { upsertAgentDraft } from './upsert-agent-draft';

/** Minimal storage surface, injectable for tests. */
export interface AgentDraftStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): AgentDraftStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Accessing localStorage itself throws in some private/sandboxed contexts.
    return null;
  }
}

/**
 * Account-scoped storage key: an account switch never surfaces the
 * previous account's drafts (.agents/requirements/ux-phase27.md).
 */
export function agentDraftsStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey(AGENT_DRAFTS_STORAGE_KEY)
    : accountMirrorKey(AGENT_DRAFTS_STORAGE_KEY, userId);
}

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

/** The saved draft text for one conversation ('' when none). */
export function readAgentDraft(
  draftId: string,
  storage: AgentDraftStorage | null = defaultStorage(),
): string {
  return loadAgentDrafts(storage)[draftId]?.text ?? '';
}
