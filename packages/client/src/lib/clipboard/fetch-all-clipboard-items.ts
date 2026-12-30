/**
 * Page through the whole clipboard history list (database.md §22
 * keyset pagination) so account sync merges every server row, not
 * just the first page. Fails closed on a page that makes no
 * progress — an empty page or a repeated cursor would otherwise
 * loop forever re-delivering the same rows.
 */
export async function fetchAllClipboardItems<Item>(
  fetchPage: (cursor: string | null) => Promise<{ items: Item[]; nextCursor: string | null }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    if (page.nextCursor === null) return items;
    if (page.items.length === 0 || page.nextCursor === cursor) {
      throw new Error('Clipboard pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
