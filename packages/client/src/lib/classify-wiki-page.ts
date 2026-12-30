import { SPECIAL_PAGES, type WikiPageRef } from './github-wiki';
import { isWikiPagePath } from './is-wiki-page-path';
import { wikiExtension } from './wiki-extension';
import { wikiTitleFromPath } from './wiki-title-from-path';

export function classifyWikiPage(path: string): WikiPageRef | null {
  if (!isWikiPagePath(path)) return null;
  const extension = wikiExtension(path) ?? '';
  const stem = (path.split('/').at(-1) ?? '').slice(0, -extension.length).toLowerCase();
  return {
    path,
    title: wikiTitleFromPath(path),
    kind: SPECIAL_PAGES[stem] ?? 'page',
    extension,
  };
}
