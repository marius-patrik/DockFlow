import { classifyWikiPage } from './classify-wiki-page';
import type { WikiPageRef } from './github-wiki';
import { sortWikiPages } from './sort-wiki-pages';

export function listWikiPages(paths: string[]): WikiPageRef[] {
  return sortWikiPages(
    paths.map(classifyWikiPage).filter((page): page is WikiPageRef => page !== null),
  );
}
