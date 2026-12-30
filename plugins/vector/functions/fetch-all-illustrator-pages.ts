/**
 * Page through the whole illustrator documents list (keyset
 * cursor, database.md §22) so the panel sees every saved
 * document, not just the first page. A page whose rows are all
 * trashed returns no items with a live, advancing cursor and
 * paging continues past it; a repeated cursor fails closed
 * instead of looping forever re-delivering the same rows.
 */
export async function fetchAllIllustratorPages<Item>(
  fetchPage: (cursor: string | null) => Promise<{ items: Item[]; nextCursor: string | null }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    if (page.nextCursor === null) return items;
    if (page.nextCursor === cursor) {
      throw new Error('Keyset pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
