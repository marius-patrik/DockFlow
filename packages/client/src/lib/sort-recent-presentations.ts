/** Recent list order: pinned first, then most recently modified. */
export function sortRecentPresentations<T extends { pinned: boolean; updatedAt: string }>(
  rows: T[],
): T[] {
  return [...rows].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}
