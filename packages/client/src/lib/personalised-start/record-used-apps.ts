/**
 * Fold newly seen panel ids into the used-apps record (UX §1
 * self-check): file/editor tab ids count as their app, unknown ids
 * are dropped, and recorded apps are never removed, so the count
 * only ever grows. Returns the same array when nothing is new, so
 * callers can skip persisting.
 */
export function recordUsedApps(
  recorded: readonly string[],
  seenPanelIds: readonly string[],
  allAppIds: readonly string[],
): string[] {
  const all = new Set(allAppIds);
  const next = new Set(recorded.filter((id) => all.has(id)));
  for (const id of seenPanelIds) {
    const appId = id.split(':')[0] ?? id;
    if (all.has(appId)) next.add(appId);
    else if (appId === 'editor' && all.has('document')) next.add('document');
  }
  if (next.size === recorded.length && recorded.every((id) => next.has(id))) {
    return recorded as string[];
  }
  return [...next];
}
