import type { RecentEntry } from './lifecycle-templates';

export function clearRecents(recents: RecentEntry[], keepPinned = true): RecentEntry[] {
  return keepPinned ? recents.filter((r) => r.pinned) : [];
}
