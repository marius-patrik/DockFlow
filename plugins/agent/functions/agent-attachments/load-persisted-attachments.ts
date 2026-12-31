import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import {
  AGENT_ATTACHMENTS_STORAGE_KEY,
  type PersistedAttachmentMap,
} from './agent-attachment-types';
import { parsePersistedAttachments } from './parse-persisted-attachments';
import type { AttachmentStorage } from './persisted-attachments-storage';
import { defaultStorage } from './persisted-attachments-storage-default-storage';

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
