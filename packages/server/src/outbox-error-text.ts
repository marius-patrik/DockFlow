import { LAST_ERROR_MAX_CHARS } from './outbox-relay';

export function outboxErrorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, LAST_ERROR_MAX_CHARS);
}
