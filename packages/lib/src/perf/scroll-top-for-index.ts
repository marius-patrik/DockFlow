/**
 * Scroll offset that brings `index` into the viewport with the
 * minimal move (UX checklist §10, TODO row 45) — keyboard focus in a
 * virtualised list scrolls the row into the window first, so focus
 * and scroll anchoring stay stable.
 */
export function scrollTopForIndex(input: {
  index: number;
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  count: number;
}): number {
  const rowHeight = Math.max(1, input.rowHeight || 1);
  const index = Math.max(0, Math.min(Math.max(0, input.count - 1), Math.floor(input.index) || 0));
  const top = index * rowHeight;
  const bottom = top + rowHeight;
  if (top < input.scrollTop) return top;
  if (bottom > input.scrollTop + input.viewportHeight) {
    return Math.max(0, bottom - input.viewportHeight);
  }
  return Math.max(0, input.scrollTop || 0);
}
