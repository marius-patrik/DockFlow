import type { CloseDecision, DocumentSession } from './lifecycle';

export function closeDecision(session: DocumentSession): CloseDecision {
  if (!session.dirty) return 'close';
  return session.readOnly ? 'prompt-read-only' : 'prompt-save';
}
