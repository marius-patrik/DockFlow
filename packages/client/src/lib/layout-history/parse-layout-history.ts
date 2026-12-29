import {
  EMPTY_LAYOUT_HISTORY,
  LAYOUT_HISTORY_CAP,
  type LayoutHistory,
} from './record-layout-snapshot';

/** Junk-tolerant parse of the persisted history; anything malformed
 *  reads as an empty history rather than breaking layout restore. */
export function parseLayoutHistory(raw: string | null): LayoutHistory {
  if (!raw) return EMPTY_LAYOUT_HISTORY;
  try {
    const value = JSON.parse(raw) as Partial<LayoutHistory>;
    if (!Array.isArray(value.entries)) return EMPTY_LAYOUT_HISTORY;
    const entries = value.entries
      .filter((entry): entry is string => typeof entry === 'string' && entry.length > 0)
      .slice(-LAYOUT_HISTORY_CAP);
    if (entries.length === 0) return EMPTY_LAYOUT_HISTORY;
    const index =
      typeof value.index === 'number' && Number.isFinite(value.index)
        ? Math.min(Math.max(Math.trunc(value.index), 0), entries.length - 1)
        : entries.length - 1;
    return { entries, index };
  } catch {
    return EMPTY_LAYOUT_HISTORY;
  }
}
