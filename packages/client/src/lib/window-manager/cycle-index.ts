/** Next index when cycling floating windows, with wrap-around. */
export function cycleIndex(count: number, current: number, delta: -1 | 1): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return delta === 1 ? 0 : count - 1;
  return (current + delta + count) % count;
}
