import type { RecentEntry } from './lifecycle-templates';

export function recordRecent(
  recents: RecentEntry[],
  entry: { documentId: number | null; name: string },
  now = Date.now(),
  cap = 50,
): RecentEntry[] {
  const existing = recents.find((r) => r.documentId === entry.documentId && r.name === entry.name);
  const rest = recents.filter((r) => r !== existing);
  return [
    {
      documentId: entry.documentId,
      name: entry.name,
      openedAt: now,
      pinned: existing?.pinned ?? false,
      missing: false,
    },
    ...rest,
  ]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, cap);
}
