import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import {
  AGENT_ATTACHMENTS_STORAGE_KEY,
  type AgentAttachment,
  type PersistedAttachmentMap,
} from './agent-attachment-types';
import { parsePersistedAttachments } from './parse-persisted-attachments';

/**
 * Account-scoped persistence for composer attachments (UX §20
 * Agent panel): an account switch never surfaces the previous
 * account's files, and storage failures are silent — recovery is
 * a convenience, never a crash. Read-modify-write per draft id so
 * two composers cannot clobber each other's entries.
 */
export interface AttachmentStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): AttachmentStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Accessing localStorage itself throws in some private/sandboxed contexts.
    return null;
  }
}

export function loadPersistedAttachments(
  storage: AttachmentStorage | null = defaultStorage(),
  now: number = Date.now(),
): PersistedAttachmentMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY));
    return raw === null ? {} : parsePersistedAttachments(JSON.parse(raw) as unknown, now);
  } catch (error) {
    reportCaughtError('load persisted attachments', error);
    return {};
  }
}

export function readPersistedAttachments(
  draftId: string,
  storage: AttachmentStorage | null = defaultStorage(),
  now: number = Date.now(),
): AgentAttachment[] {
  return loadPersistedAttachments(storage, now)[draftId]?.attachments ?? [];
}

/** Persist one conversation's attachments; empty removes the entry (send/clear). */
export function writePersistedAttachments(
  draftId: string,
  attachments: AgentAttachment[],
  storage: AttachmentStorage | null = defaultStorage(),
  now: number = Date.now(),
): AgentAttachment[] {
  if (!storage) return attachments;
  const next = loadPersistedAttachments(storage, now);
  if (attachments.length === 0) {
    delete next[draftId];
  } else {
    next[draftId] = { attachments, updatedAt: now };
  }
  const parsed = parsePersistedAttachments(next, now);
  try {
    if (Object.keys(parsed).length === 0) {
      storage.removeItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY));
    } else {
      storage.setItem(accountMirrorKey(AGENT_ATTACHMENTS_STORAGE_KEY), JSON.stringify(parsed));
    }
  } catch {
    // Quota/private mode: attachments stay in memory for this session.
  }
  return parsed[draftId]?.attachments ?? [];
}
