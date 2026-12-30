/**
 * Page through a whole keyset-paginated workspace list API
 * (database.md §22) so callers that need every row are not capped
 * at the first page. Fails closed on a page that makes no progress
 * — an empty page or a repeated cursor would otherwise loop
 * forever re-delivering the same rows.
 */
export async function fetchAllWorkspacePages<Item>(
  fetchPage: (cursor: string | null) => Promise<{ items: Item[]; nextCursor: string | null }>,
): Promise<Item[]> {
  const items: Item[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    if (page.nextCursor === null) return items;
    if (page.items.length === 0 || page.nextCursor === cursor) {
      throw new Error('Keyset pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
