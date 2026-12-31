import type { ReadingListEntry } from '@dockflow/plugin-browser/functions/browser-reading-list/reading-list-entry';

/** Add (or refresh) a page at the top of the reading list, unread. */
export function addReadingListEntry(
  list: ReadingListEntry[],
  entry: { url: string; title: string },
  now: number,
): ReadingListEntry[] {
  if (!entry.url || entry.url === 'about:newtab') return list;
  return [
    { url: entry.url, title: entry.title, addedAt: now, read: false },
    ...list.filter((item) => item.url !== entry.url),
  ];
}
