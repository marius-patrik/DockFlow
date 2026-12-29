/**
 * GitHub wiki pure engine (Repository parity slice 22,
 * .agents/notes/requirements/github.md §14). GitHub exposes no wiki REST/GraphQL
 * API: a wiki is a separate git repository
 * (https://github.com/<owner>/<repo>.wiki.git) whose root holds one
 * file per page. This module owns the page model — filename/title
 * mapping, special pages, ordering, search, history parsing and
 * link rewriting — so the server git transport and the panel share
 * one definition.
 */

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

const SPECIAL_PAGES: Record<string, WikiPageKind> = {
  _sidebar: 'sidebar',
  _footer: 'footer',
  _header: 'header',
};

export function wikiExtension(path: string): string | null {
  const lower = path.toLowerCase();
  return WIKI_EXTENSIONS.find((extension) => lower.endsWith(extension)) ?? null;
}

export function isWikiPagePath(path: string): boolean {
  if (!path || path.startsWith('/') || path.includes('\\')) return false;
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return false;
  }
  if (segments[0] === '.git') return false;
  return wikiExtension(path) !== null;
}

/** "guides/Getting-Started.md" -> "Getting Started" (folder kept in path only). */
export function wikiTitleFromPath(path: string): string {
  const extension = wikiExtension(path) ?? '';
  const base = path.split('/').at(-1) ?? path;
  const stem = extension ? base.slice(0, -extension.length) : base;
  const title = stem.replace(/[-_]+/g, ' ').trim();
  return title || stem;
}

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

export function listWikiPages(paths: string[]): WikiPageRef[] {
  return sortWikiPages(
    paths.map(classifyWikiPage).filter((page): page is WikiPageRef => page !== null),
  );
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export interface WikiSearchHit {
  path: string;
  title: string;
  /** 1-based line of the first content match, null for title-only. */
  line: number | null;
  excerpt: string;
}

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

export interface WikiHistoryEntry {
  sha: string;
  author: string;
  email: string;
  date: string;
  message: string;
}

/**
 * Parse `git log --format=%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e`
 * output (unit/record separators, so messages may contain anything
 * except a newline, which %s already strips).
 */
export function parseWikiHistory(output: string): WikiHistoryEntry[] {
  return output
    .split('\x1e')
    .map((record) => record.replace(/^\n+/, ''))
    .filter((record) => record.trim())
    .map((record) => {
      const [sha = '', author = '', email = '', date = '', message = ''] = record.split('\x1f');
      return { sha: sha.trim(), author, email, date, message };
    })
    .filter((entry) => /^[0-9a-f]{7,64}$/i.test(entry.sha));
}

/**
 * Rewrite wiki-internal markdown links to a Dockflow-internal
 * scheme the panel intercepts: [text](Page-Name),
 * [text](Page-Name#anchor) and [[Page Name]] / [[text|Page]].
 * External, anchor-only, image and already-schemed links are left
 * alone. The panel maps `/dockflow-wiki/<path>` back to a page.
 */
export function rewriteWikiLinks(markdown: string, pages: WikiPageRef[]): string {
  const byTitle = new Map<string, WikiPageRef>();
  const byStem = new Map<string, WikiPageRef>();
  for (const page of pages) {
    byTitle.set(fold(page.title), page);
    const stem = page.path.slice(0, -page.extension.length);
    byStem.set(fold(stem), page);
    byStem.set(fold(stem.split('/').at(-1) ?? stem), page);
  }
  const resolve = (target: string): WikiPageRef | null => {
    const decoded = safeDecode(target.trim());
    const stem = decoded.replace(/\.(md|markdown)$/i, '');
    return (
      byStem.get(fold(stem)) ??
      byStem.get(fold(stem.replace(/\s+/g, '-'))) ??
      byTitle.get(fold(decoded)) ??
      null
    );
  };
  const withWikiLinks = markdown.replace(
    /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
    (_match, first: string, second?: string) => {
      // GitHub: [[Page]] or [[link text|Page]].
      const target = second ?? first;
      const label = second ? first : first;
      const page = resolve(target);
      return page ? `[${label}](/dockflow-wiki/${encodeURIComponent(page.path)})` : label;
    },
  );
  return withWikiLinks.replace(
    /(?<!!)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    (match, label: string, target: string) => {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('/')) {
        return match;
      }
      const [pathPart] = target.split('#');
      const page = pathPart ? resolve(pathPart) : null;
      return page ? `[${label}](/dockflow-wiki/${encodeURIComponent(page.path)})` : match;
    },
  );
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Commit message github.com uses for wiki edits, kept recognisable. */
export function wikiCommitMessage(action: 'create' | 'update' | 'delete', title: string): string {
  if (action === 'create') return `Created ${title} (markdown)`;
  if (action === 'delete') return `Deleted ${title} (markdown)`;
  return `Updated ${title} (markdown)`;
}
