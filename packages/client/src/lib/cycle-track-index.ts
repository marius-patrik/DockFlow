/**
 * Next index cycling through -1 (off) then 0..count-1, for subtitle
 * and audio track cycling. Returns -1 when there are no tracks.
 */
export function cycleTrackIndex(current: number | null, count: number): number {
  if (count <= 0) return -1;
  const position = current === null ? -1 : current;
  const next = position + 1;
  return next >= count ? -1 : next;
}
