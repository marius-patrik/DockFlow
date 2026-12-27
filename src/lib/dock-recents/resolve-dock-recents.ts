/**
 * Recents/open-apps section contents: open panels that are not pinned,
 * most-recently-activated first, then any remaining open panels in
 * open order, capped at `count` (clamped 0-10, junk -> 3).
 */
export function resolveDockRecents(input: {
  pinned: readonly string[];
  open: readonly string[];
  mru: readonly string[];
  count: unknown;
}): string[] {
  const count =
    typeof input.count === 'number' && Number.isFinite(input.count)
      ? Math.min(10, Math.max(0, Math.floor(input.count)))
      : 3;
  if (count === 0) return [];
  const pinned = new Set(input.pinned);
  const open = new Set(input.open);
  const seen = new Set<string>();
  const recents: string[] = [];
  for (const id of [...input.mru, ...input.open]) {
    if (!open.has(id) || pinned.has(id) || seen.has(id)) continue;
    seen.add(id);
    recents.push(id);
    if (recents.length >= count) break;
  }
  return recents;
}
