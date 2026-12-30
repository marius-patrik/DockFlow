import { encodeProfileCursor } from './encode-profile-cursor';

/**
 * Slice a `limit + 1` probe of valid profile folders (already in
 * folder-name order, invalid folders excluded before paging)
 * into one profiles page (database.md §22). `nextCursor` carries
 * the folder name of the last returned profile whenever the
 * probe row exists beyond it; an exact fit and an empty page
 * end with `nextCursor: null`.
 */
export function profileKeysetPage<Item extends { entry: string }>(
  rows: Item[],
  limit: number,
): { items: Item[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: rows.length > limit && last ? encodeProfileCursor({ entry: last.entry }) : null,
  };
}
