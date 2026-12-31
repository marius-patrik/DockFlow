import type { RecentEntry } from './lifecycle-templates';

export function toggleRecentPin(recents: RecentEntry[], index: number): RecentEntry[] {
  return recents
    .map((r, i) => (i === index ? { ...r, pinned: !r.pinned } : r))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt);
}
