/**
 * Page through the whole SSH-host list (database.md §22 keyset
 * pagination) so the host switcher and Remote panel see every
 * registered host, not just the first page. `activeId` rides every
 * page; the last page's value wins. Fails closed on a page that
 * makes no progress — an empty page or a repeated cursor would
 * otherwise loop forever re-delivering the same hosts.
 */
export async function fetchAllHostPages<Host, ActiveId>(
  fetchPage: (
    cursor: string | null,
  ) => Promise<{ hosts: Host[]; activeId: ActiveId; nextCursor: string | null }>,
): Promise<{ hosts: Host[]; activeId: ActiveId }> {
  const hosts: Host[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await fetchPage(cursor);
    hosts.push(...page.hosts);
    if (page.nextCursor === null) return { hosts, activeId: page.activeId };
    if (page.hosts.length === 0 || page.nextCursor === cursor) {
      throw new Error('Host pagination made no progress');
    }
    cursor = page.nextCursor;
  }
}
