import { toolbarRowTotalPx } from './toolbar-row-total-px';

/**
 * Global-toolbar overflow partition (UX §20 Shell): when the measured
 * buttons do not all fit, the highest-priority actions stay visible
 * and the rest move into the "More" menu — priority, not registration
 * order, decides what survives a narrow titlebar. Both partitions
 * keep registration order, so the visible row never reshuffles.
 * `reservedPx` is space already taken (focus chip, help button);
 * `overflowButtonPx` is reserved only when something overflows.
 */
export function partitionToolbarOverflow<T extends { priority?: number | undefined }>(
  actions: readonly T[],
  widths: readonly number[],
  availablePx: number,
  reservedPx: number,
  gapPx: number,
  overflowButtonPx: number,
): { visible: T[]; overflow: T[] } {
  const total = toolbarRowTotalPx(actions.length, widths, reservedPx, gapPx);
  if (widths.length !== actions.length || total <= availablePx) {
    return { visible: [...actions], overflow: [] };
  }
  const budget = availablePx - reservedPx - gapPx - overflowButtonPx;
  const byPriority = actions
    .map((action, index) => ({ action, index, width: widths[index] ?? 0 }))
    .sort((a, b) => (b.action.priority ?? 0) - (a.action.priority ?? 0) || a.index - b.index);
  const kept = new Set<number>();
  let used = 0;
  for (const entry of byPriority) {
    const next = used + (kept.size > 0 ? gapPx : 0) + entry.width;
    if (next > budget) continue;
    used = next;
    kept.add(entry.index);
  }
  return {
    visible: actions.filter((_, index) => kept.has(index)),
    overflow: actions.filter((_, index) => !kept.has(index)),
  };
}
