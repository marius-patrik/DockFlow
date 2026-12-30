import type { UIMessage } from 'ai';
import type { StoredMessage } from './api';
import { partsArray } from './parts-array';

export function toUIMessages(messages: StoredMessage[]): UIMessage[] {
  return messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => ({
      id: String(message.id),
      role: message.role as 'user' | 'assistant',
      parts: partsArray(message.parts) as UIMessage['parts'],
    }));
}
