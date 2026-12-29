/**
 * Resolve the render order of stacked sidebar sections (UX §20 Shell):
 * the workspace's remembered order first (ids still available, each
 * once), then any available section the memory does not mention, in
 * its default position. Sections hidden by settings simply drop out
 * and return to their remembered place when shown again.
 */
export function orderSidebarSections(
  available: readonly string[],
  remembered: readonly string[] | undefined,
): string[] {
  const availableSet = new Set(available);
  const ordered: string[] = [];
  for (const id of remembered ?? []) {
    if (availableSet.has(id) && !ordered.includes(id)) ordered.push(id);
  }
  for (const id of available) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
}
