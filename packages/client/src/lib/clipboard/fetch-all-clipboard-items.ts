/**
 * Walk every keyset page of `clipboard.list` (database.md
 * §22) for the account sync merge, which needs the whole
 * server history — a first-page-only read (row limit or the
 * per-page byte bound) would silently miss older copies.
 * Stops on a null cursor; a repeated cursor (a server bug)
 * also stops the walk instead of looping.
 */
export async function fetchAllClipboardItems<Item>(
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
