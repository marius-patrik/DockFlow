/**
 * Pure coalescing decision (database.md §19 write scaling): an
 * unnamed save inside the account's coalesce window of the latest
 * append folds into that append instead of writing another
 * full-state row — the document state itself is saved by the
 * caller either way, history catches up on the first save after
 * the window. Named snapshots and a zero window never coalesce.
 */
export function shouldCoalesceDocUpdate(input: {
  lastAppendAt: Date | null;
  now: Date;
  name?: string | null | undefined;
  coalesceMs: number;
}): boolean {
  if (input.name?.trim()) return false;
  if (!input.lastAppendAt || input.coalesceMs <= 0) return false;
  return input.now.getTime() - input.lastAppendAt.getTime() < input.coalesceMs;
}
