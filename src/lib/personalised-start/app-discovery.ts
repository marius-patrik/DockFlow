/**
 * Analytics-free discovery self-check (UX §1): how many of the apps
 * this device has opened, counted locally from the monotonic
 * used-apps record, plus the first app never opened as the nudge target. Nothing
 * leaves the device; file/editor tab ids count as their app.
 */
export interface AppDiscovery {
  usedCount: number;
  totalCount: number;
  nextAppId: string | null;
}

export function appDiscovery(
  usedPanelIds: readonly string[],
  allAppIds: readonly string[],
): AppDiscovery {
  const all = new Set(allAppIds);
  const used = new Set<string>();
  for (const id of usedPanelIds) {
    const appId = id.split(':')[0] ?? id;
    if (all.has(appId)) used.add(appId);
    else if (appId === 'editor') used.add('document');
  }
  const nextAppId = allAppIds.find((id) => !used.has(id)) ?? null;
  return { usedCount: used.size, totalCount: allAppIds.length, nextAppId };
}
