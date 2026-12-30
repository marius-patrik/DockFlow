import type { WikiPageRef } from '@dockflow/lib/github-wiki';
import { fold } from './github-wiki-fold';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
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
