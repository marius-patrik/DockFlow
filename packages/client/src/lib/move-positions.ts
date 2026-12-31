/**
 * Move tracks at the given positions to a target index (multi-select
 * reorder), preserving their relative order.
 */
export function movePositions(
  trackIds: number[],
  positions: number[],
  targetIndex: number,
): number[] {
  const moving = new Set(positions.filter((p) => p >= 0 && p < trackIds.length));
  if (moving.size === 0) return [...trackIds];
  const moved = trackIds.filter((_, index) => moving.has(index));
  const rest = trackIds.filter((_, index) => !moving.has(index));
  const before = [...moving].filter((p) => p < targetIndex).length;
  const insertAt = Math.max(0, Math.min(rest.length, targetIndex - before));
  return [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)];
}
