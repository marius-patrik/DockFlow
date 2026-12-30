import type { WikiPageRef } from '@dockflow/lib/github-wiki';
import { classifyWikiPage } from './classify-wiki-page';
import { sortWikiPages } from './sort-wiki-pages';

export function listWikiPages(paths: string[]): WikiPageRef[] {
  return sortWikiPages(
    paths.map(classifyWikiPage).filter((page): page is WikiPageRef => page !== null),
  );
}
