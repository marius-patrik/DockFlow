/** Next index for ArrowUp/ArrowDown search-result navigation, wrapping at both ends. */
export function nextSearchResultIndex(current: number, count: number, delta: 1 | -1): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return delta === 1 ? 0 : count - 1;
  return (current + delta + count) % count;
}
