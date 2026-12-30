import type { CommentSyncState } from './collaboration';

/** Resolve/reopen sync: last writer wins by timestamp, idempotent replay. */
export function applyCommentSync(
  states: CommentSyncState[],
  incoming: CommentSyncState,
): CommentSyncState[] {
  const existing = states.find((s) => s.id === incoming.id);
  if (existing && existing.updatedAt >= incoming.updatedAt) return states;
  return [...states.filter((s) => s.id !== incoming.id), incoming];
}
