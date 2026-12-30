import type { BookmarkEntry } from './links';

export function sortBookmarks(
  bookmarks: BookmarkEntry[],
  by: 'name' | 'location',
): BookmarkEntry[] {
  const sorted = [...bookmarks];
  if (by === 'name') {
    sorted.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
    );
  } else {
    sorted.sort((a, b) => a.order - b.order);
  }
  return sorted;
}
