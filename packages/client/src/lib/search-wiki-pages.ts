import type { WikiSearchHit } from '@dockflow/lib/github-wiki';
import { fold } from './github-wiki-fold';

/** Diacritics-insensitive title + content search over page bodies. */
export function searchWikiPages(
  pages: Array<{ path: string; title: string; content: string }>,
  query: string,
  limit = 50,
): WikiSearchHit[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const hits: WikiSearchHit[] = [];
  for (const page of pages) {
    const titleHit = fold(page.title).includes(needle) || fold(page.path).includes(needle);
    let line: number | null = null;
    let excerpt = '';
    const lines = page.content.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      if (fold(lines[index] ?? '').includes(needle)) {
        line = index + 1;
        excerpt = (lines[index] ?? '').trim().slice(0, 200);
        break;
      }
    }
    if (titleHit || line !== null) {
      hits.push({ path: page.path, title: page.title, line, excerpt });
      if (hits.length >= limit) break;
    }
  }
  return hits;
}
