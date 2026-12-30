import type { StoredMessage } from './api';
import { loadMirror } from './load-mirror';
import { saveMirror } from './save-mirror';

export function mirrorMessages(conversationId: number, messages: StoredMessage[]): void {
  const mirror = loadMirror();
  saveMirror({ messages: { ...mirror.messages, [String(conversationId)]: messages } });
}
