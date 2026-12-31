export const WIKI_EXTENSIONS = [
  '.md',
  '.markdown',
  '.mdown',
  '.rst',
  '.txt',
  '.mediawiki',
  '.creole',
  '.org',
  '.pod',
  '.rdoc',
  '.textile',
  '.wiki',
] as const;

export type WikiPageKind = 'page' | 'sidebar' | 'footer' | 'header';

export interface WikiPageRef {
  /** Repository-relative path, e.g. "Home.md" or "guides/Setup.md". */
  path: string;
  /** Display title derived from the filename. */
  title: string;
  kind: WikiPageKind;
  extension: string;
}

export const SPECIAL_PAGES: Record<string, WikiPageKind> = {
  _sidebar: 'sidebar',
  _footer: 'footer',
  _header: 'header',
};

export interface WikiSearchHit {
  path: string;
  title: string;
  /** 1-based line of the first content match, null for title-only. */
  line: number | null;
  excerpt: string;
}

export interface WikiHistoryEntry {
  sha: string;
  author: string;
  email: string;
  date: string;
  message: string;
}
export { rewriteWikiLinks } from '../../../packages/lib/src/github-wiki';
