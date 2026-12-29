import type { ReadingListEntry } from './reading-list-entry';

/** Mark one entry read/unread, or remove it when `read` is null. */
export function updateReadingListEntry(
  list: ReadingListEntry[],
  url: string,
  read: boolean | null,
): ReadingListEntry[] {
  if (read === null) return list.filter((item) => item.url !== url);
  return list.map((item) => (item.url === url ? { ...item, read } : item));
}
