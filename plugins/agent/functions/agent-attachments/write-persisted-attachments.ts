import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { AGENT_ATTACHMENTS_STORAGE_KEY, type AgentAttachment } from './agent-attachment-types';
import { loadPersistedAttachments } from './load-persisted-attachments';
import { parsePersistedAttachments } from './parse-persisted-attachments';
import type { AttachmentStorage } from './persisted-attachments-storage';
import { defaultStorage } from './persisted-attachments-storage-default-storage';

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
