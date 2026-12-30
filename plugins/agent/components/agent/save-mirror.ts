import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import {
  type AgentMirror,
  MAX_MIRRORED_FILE_URL,
  MAX_MIRRORED_MESSAGES,
  MIRROR_KEY,
  type StoredMessage,
} from './api';
import { loadMirror } from './load-mirror';
import { partsArray } from './parts-array';

function stripLargeFiles(messages: StoredMessage[]): StoredMessage[] {
  return messages.slice(-MAX_MIRRORED_MESSAGES).map((message) => ({
    ...message,
    metadata: undefined,
    parts: partsArray(message.parts).map((part) =>
      part.type === 'file' &&
      typeof part.url === 'string' &&
      part.url.length > MAX_MIRRORED_FILE_URL
        ? { ...part, url: '', truncated: true }
        : part,
    ),
  }));
}

export function saveMirror(patch: Partial<AgentMirror>): void {
  try {
    const next = { ...loadMirror(), ...patch };
    if (patch.messages) {
      next.messages = Object.fromEntries(
        Object.entries(patch.messages).map(([id, messages]) => [id, stripLargeFiles(messages)]),
      );
    }
    writeScopedMirror(MIRROR_KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked: the server copy still persists.
  }
}
