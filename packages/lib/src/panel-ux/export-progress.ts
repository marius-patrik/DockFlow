/**
 * Determinate progress for a whole-table export (UX checklist §20
 * Database): fetched rows against the filtered total the server
 * reported, as a whole percent plus the next chunk offset, or null
 * when every row is in. A total of zero completes immediately.
 */
export function exportProgress(
  fetched: number,
  total: number,
): { percent: number; nextOffset: number | null } {
  if (total <= 0) return { percent: 100, nextOffset: null };
  const done = Math.min(Math.max(fetched, 0), total);
  return {
    percent: Math.floor((done / total) * 100),
    nextOffset: done >= total ? null : done,
  };
}
