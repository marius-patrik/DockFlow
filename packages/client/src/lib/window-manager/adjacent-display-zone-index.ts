/** Next/previous zone index, wrapping; -1 when there is nowhere to go. */
export function adjacentDisplayZoneIndex(count: number, current: number, delta: -1 | 1): number {
  if (count <= 1) return -1;
  const from = current >= 0 && current < count ? current : 0;
  return (from + delta + count) % count;
}
