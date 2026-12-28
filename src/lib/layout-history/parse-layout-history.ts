import { LAYOUT_HISTORY_MAX, type LayoutHistory } from './layout-history-types';

/** Fail-closed parse of the persisted ring; corrupt reads as empty. */
export function parseLayoutHistory(raw: unknown): LayoutHistory {
  const empty: LayoutHistory = { entries: [], index: -1 };
  if (typeof raw !== 'string' || raw.length > 2_000_000) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<LayoutHistory>;
    if (!Array.isArray(parsed.entries)) return empty;
    const entries = parsed.entries
      .filter(
        (entry): entry is { blobJson: string; at: number } =>
          typeof entry?.blobJson === 'string' && typeof entry?.at === 'number',
      )
      .slice(-LAYOUT_HISTORY_MAX);
    if (entries.length === 0) return empty;
    const index =
      typeof parsed.index === 'number'
        ? Math.min(Math.max(Math.trunc(parsed.index), 0), entries.length - 1)
        : entries.length - 1;
    return { entries, index };
  } catch {
    return empty;
  }
}
