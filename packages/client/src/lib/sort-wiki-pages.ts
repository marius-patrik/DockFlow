import type { WikiPageKind, WikiPageRef } from '@dockflow/lib/github-wiki';

/** Home first, then alphabetical; special pages last in fixed order. */
export function sortWikiPages(pages: WikiPageRef[]): WikiPageRef[] {
  const kindRank: Record<WikiPageKind, number> = { page: 0, sidebar: 1, header: 2, footer: 3 };
  return [...pages].sort((a, b) => {
    if (kindRank[a.kind] !== kindRank[b.kind]) return kindRank[a.kind] - kindRank[b.kind];
    const aHome = a.title.toLowerCase() === 'home' && !a.path.includes('/');
    const bHome = b.title.toLowerCase() === 'home' && !b.path.includes('/');
    if (aHome !== bHome) return aHome ? -1 : 1;
    return a.path.localeCompare(b.path, undefined, { sensitivity: 'base' });
  });
}
