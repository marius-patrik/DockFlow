import type { StoredMessage } from './api';
import { loadMirror } from './load-mirror';

export function mirroredMessages(conversationId: number): StoredMessage[] {
  return loadMirror().messages[String(conversationId)] ?? [];
}
