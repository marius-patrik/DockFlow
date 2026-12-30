import { coalesceHistory } from './coalesce-history';

/** Per-user undo: only that user's steps are undoable by them. */
export function undoableFor(entries: unknown, userId: string) {
  const { steps } = coalesceHistory(entries);
  return { userId, steps: steps.filter((s) => !s.userId || s.userId === userId) };
}
