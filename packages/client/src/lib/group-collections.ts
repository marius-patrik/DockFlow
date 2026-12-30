import { collectionName } from './collection-name';
import type { CollectionGroup, LibraryViewItem } from './video-metadata';

export function groupCollections(items: LibraryViewItem[]): CollectionGroup[] {
  const byName = new Map<string, LibraryViewItem[]>();
  for (const item of items) {
    const name = collectionName(item);
    if (!name) continue;
    const list = byName.get(name) ?? [];
    list.push(item);
    byName.set(name, list);
  }
  // The franchise's first film usually carries the bare base title
  // ("Dune" beside "Dune Part Two") — pull it into its collection.
  for (const item of items) {
    if (collectionName(item)) continue;
    const list = byName.get(item.title);
    if (list && !list.some((entry) => entry.id === item.id)) list.push(item);
  }
  return [...byName.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([name, list]) => ({
      name,
      items: [...list].sort(
        (a, b) => (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
