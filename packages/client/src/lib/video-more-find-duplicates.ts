import { foldText } from './fold-text';
import type { DuplicateGroup, LibraryItemLite } from './video-more';

export function findDuplicates(items: LibraryItemLite[]): DuplicateGroup[] {
  const groups = new Map<string, LibraryItemLite[]>();
  for (const item of items) {
    const key = foldText(item.title)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (!key) continue;
    const bucket = groups.get(key) ?? [];
    // Same title but wildly different duration = different work.
    const compatible = bucket.every(
      (other) =>
        item.durationSec === null ||
        other.durationSec === null ||
        Math.abs(item.durationSec - other.durationSec) <= Math.max(30, item.durationSec * 0.05),
    );
    if (compatible) bucket.push(item);
    groups.set(key, bucket);
  }
  return [...groups.entries()]
    .filter(([, bucket]) => bucket.length > 1)
    .map(([title, bucket]) => {
      const ranked = [...bucket].sort(
        (a, b) => (b.height ?? 0) - (a.height ?? 0) || b.sizeBytes - a.sizeBytes,
      );
      return { title, items: ranked, bestPath: ranked[0]!.path };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
