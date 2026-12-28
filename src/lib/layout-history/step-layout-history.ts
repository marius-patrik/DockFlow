import type { LayoutHistory } from './record-layout-snapshot';

/**
 * Step one arrangement back (-1) or forward (+1). At either end the
 * history is returned unchanged with a null entry, so callers can
 * explain "already at the oldest arrangement" instead of no-oping
 * silently.
 */
export function stepLayoutHistory(
  history: LayoutHistory,
  direction: -1 | 1,
): { history: LayoutHistory; entry: string | null } {
  const index = history.index + direction;
  const entry = history.entries[index];
  if (entry === undefined) return { history, entry: null };
  return { history: { entries: history.entries, index }, entry };
}
