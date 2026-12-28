/**
 * Keyboard tab-move target (UX §8 drag alternative): the index a tab
 * lands on when moved one step left/right inside its group, clamped
 * at both ends so the move buttons disable instead of wrapping.
 */
export function nextTabIndex(current: number, delta: -1 | 1, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, current + delta));
}
