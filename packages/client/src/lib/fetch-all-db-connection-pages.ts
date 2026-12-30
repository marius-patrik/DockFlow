/**
 * Page through the whole saved-connections list (keyset cursor,
 * database.md §22) so callers that need every connection are not
 * capped at the first page. A repeated cursor fails closed instead
 * of looping forever re-delivering the same rows.
 */
export async function fetchAllDbConnectionPages<Item>(
  fetchPage: (cursor: string | null) => Promise<{ connections: Item[]; nextCursor: string | null }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    items.push(...page.connections);
    if (page.nextCursor === null) return items;
    if (page.nextCursor === cursor) {
      throw new Error('Keyset pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
