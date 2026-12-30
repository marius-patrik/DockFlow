/** Panel ids a bulk close (close others / close to the right) closes:
 * everything in `ids` except the kept tab and pinned tabs. */
export function closableTabIds(
  ids: readonly string[],
  pinnedIds: ReadonlySet<string>,
  keepId: string,
): string[] {
  return ids.filter((id) => id !== keepId && !pinnedIds.has(id));
}
