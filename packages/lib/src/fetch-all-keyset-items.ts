/**
 * Walk every keyset page of a `{ items, nextCursor }` list
 * (database.md §22) for callers that need the whole set —
 * clipboard sync merge, creator panels mirroring the full
 * library, diagram import dedupe — where a first-page-only
 * read would silently miss older rows. Stops on a null
 * cursor; a repeated cursor (a server bug) also stops the
 * walk instead of looping.
 */
export async function fetchAllKeysetItems<Item>(
  fetchPage: (cursor: string | undefined) => Promise<{
    items: Item[];
    nextCursor: string | null;
  }>,
): Promise<Item[]> {
  const all: Item[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage(cursor);
    all.push(...page.items);
    if (!page.nextCursor || seenCursors.has(page.nextCursor)) return all;
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }
}
