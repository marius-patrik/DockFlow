import type { RecentEntry } from './lifecycle-templates';

/** Mark entries whose account document is gone as missing. */
export function reconcileRecents(recents: RecentEntry[], existingIds: number[]): RecentEntry[] {
  const existing = new Set(existingIds);
  return recents.map((r) => ({
    ...r,
    missing: r.documentId !== null && !existing.has(r.documentId),
  }));
}
