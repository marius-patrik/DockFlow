import { WIKI_EXTENSIONS } from '@dockflow/lib/github-wiki';

/**
 * Title -> filename the way github.com does it: spaces become
 * dashes, characters git/URLs cannot carry are dropped. Returns
 * null when nothing usable remains.
 */
export function wikiPathFromTitle(title: string, extension = '.md'): string | null {
  const cleaned = title
    .trim()
    .replace(/[\\/:*?"<>|#[\]]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  const ext = WIKI_EXTENSIONS.includes(extension as (typeof WIKI_EXTENSIONS)[number])
    ? extension
    : '.md';
  return `${cleaned}${ext}`;
}
