/** Keep the first occurrence of each track; report what was removed. */
export function dedupeTrackIds(trackIds: number[]): {
  trackIds: number[];
  removedCount: number;
} {
  const seen = new Set<number>();
  const kept: number[] = [];
  for (const id of trackIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    kept.push(id);
  }
  return { trackIds: kept, removedCount: trackIds.length - kept.length };
}
