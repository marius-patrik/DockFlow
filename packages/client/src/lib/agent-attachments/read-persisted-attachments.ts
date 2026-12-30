import type { AgentAttachment } from './agent-attachment-types';
import { loadPersistedAttachments } from './load-persisted-attachments';
import type { AttachmentStorage } from './persisted-attachments-storage';
import { defaultStorage } from './persisted-attachments-storage-default-storage';

export function readPersistedAttachments(
  draftId: string,
  storage: AttachmentStorage | null = defaultStorage(),
  now: number = Date.now(),
): AgentAttachment[] {
  return loadPersistedAttachments(storage, now)[draftId]?.attachments ?? [];
}
