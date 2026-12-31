import { clamp, type MultiViewCell } from './video-and-more';

export function multiViewLayout(sources: string[], focusIndex = 0) {
  const clean = (Array.isArray(sources) ? sources : [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .slice(0, 4);
  if (clean.length < 2)
    return {
      ok: false as const,
      reason: 'multi-view needs 2-4 streams',
      cells: [] as MultiViewCell[],
      columns: 0,
      rows: 0,
    };
  const columns = clean.length === 2 ? 2 : 2;
  const rows = clean.length === 2 ? 1 : 2;
  const focus = clamp(Math.trunc(focusIndex) || 0, 0, clean.length - 1);
  const cells: MultiViewCell[] = clean.map((source, index) => ({
    index,
    source,
    row: Math.floor(index / columns),
    col: index % columns,
    audioFocus: index === focus,
    muted: index !== focus,
  }));
  return { ok: true as const, reason: '', cells, columns, rows };
}
