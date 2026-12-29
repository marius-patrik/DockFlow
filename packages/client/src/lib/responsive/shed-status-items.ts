/**
 * Statusbar shedding by priority (UX checklist §11): when the bar is
 * too narrow for every item, the lowest-priority items move to the
 * overflow first; critical items (sync state, errors) never shed.
 * Order of the survivors and of the overflow both stay as contributed,
 * so nothing jumps around as the window resizes. Pure.
 */

export interface ShedCandidate {
  id: string;
  /** Higher survives longer; ties shed the rightmost first. */
  priority: number;
  /** Rendered width in px, gap included. */
  widthPx: number;
  /** Critical items are always visible, even past the budget. */
  critical?: boolean;
}

export interface ShedResult<T extends ShedCandidate> {
  visible: T[];
  overflow: T[];
}

export function shedStatusItems<T extends ShedCandidate>(
  items: readonly T[],
  availableWidthPx: number,
): ShedResult<T> {
  const total = items.reduce((sum, item) => sum + item.widthPx, 0);
  if (total <= availableWidthPx) return { visible: [...items], overflow: [] };

  const sheddable = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.critical)
    .sort((a, b) => a.item.priority - b.item.priority || b.index - a.index);

  const overflowIds = new Set<string>();
  let remaining = total;
  for (const { item } of sheddable) {
    if (remaining <= availableWidthPx) break;
    overflowIds.add(item.id);
    remaining -= item.widthPx;
  }

  return {
    visible: items.filter((item) => !overflowIds.has(item.id)),
    overflow: items.filter((item) => overflowIds.has(item.id)),
  };
}
