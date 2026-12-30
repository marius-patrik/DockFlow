import type { RecentEntry } from './lifecycle-templates';

export function normalizeRecents(input: unknown): RecentEntry[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (r): r is RecentEntry =>
        !!r && typeof r === 'object' && typeof (r as RecentEntry).name === 'string',
    )
    .slice(0, 100)
    .map((r) => ({
      documentId: typeof r.documentId === 'number' ? r.documentId : null,
      name: r.name.slice(0, 200),
      openedAt: typeof r.openedAt === 'number' ? r.openedAt : 0,
      pinned: r.pinned === true,
      missing: r.missing === true,
    }));
}
