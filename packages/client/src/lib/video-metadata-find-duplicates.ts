import type { DuplicateGroup, LibraryViewItem } from './video-metadata';
import { normalizedTitle } from './video-metadata-normalized-title';

/** Duplicate detection: identical size+duration, identical normalized
 * title with duration within 2 s, or identical content hash when the
 * caller supplies hashes by item id. Each item joins at most one
 * group (hash wins, then size, then title). */
export function findDuplicates(
  items: LibraryViewItem[],
  hashes: Record<number, string> = {},
): DuplicateGroup[] {
  const claimed = new Set<number>();
  const groups: DuplicateGroup[] = [];
  const collect = (
    reason: DuplicateGroup['reason'],
    keyOf: (item: LibraryViewItem) => string | null,
  ) => {
    const byKey = new Map<string, LibraryViewItem[]>();
    for (const item of items) {
      if (claimed.has(item.id) || item.missing) continue;
      const key = keyOf(item);
      if (!key) continue;
      const list = byKey.get(key) ?? [];
      list.push(item);
      byKey.set(key, list);
    }
    for (const list of byKey.values()) {
      if (list.length < 2) continue;
      for (const item of list) claimed.add(item.id);
      groups.push({ reason, items: list });
    }
  };
  collect('same-hash', (item) => hashes[item.id] ?? null);
  collect('same-size-duration', (item) =>
    item.sizeBytes && item.durationSec ? `${item.sizeBytes}:${item.durationSec}` : null,
  );
  // Title groups need a duration tolerance, not a bucket key:
  // 200 s and 201 s are duplicates, 200 s and 260 s are not.
  const byTitle = new Map<string, LibraryViewItem[]>();
  for (const item of items) {
    if (claimed.has(item.id) || item.missing || !item.durationSec) continue;
    const key = normalizedTitle(item.title);
    const list = byTitle.get(key) ?? [];
    list.push(item);
    byTitle.set(key, list);
  }
  for (const list of byTitle.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => (a.durationSec ?? 0) - (b.durationSec ?? 0));
    let cluster: LibraryViewItem[] = [];
    const flush = () => {
      if (cluster.length >= 2) {
        for (const item of cluster) claimed.add(item.id);
        groups.push({ reason: 'same-title-duration', items: cluster });
      }
      cluster = [];
    };
    for (const item of sorted) {
      const first = cluster[0];
      if (first && (item.durationSec ?? 0) - (first.durationSec ?? 0) > 2) flush();
      cluster.push(item);
    }
    flush();
  }
  return groups;
}
