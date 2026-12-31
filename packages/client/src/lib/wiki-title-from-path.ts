import { wikiExtension } from './wiki-extension';

/** "guides/Getting-Started.md" -> "Getting Started" (folder kept in path only). */
export function wikiTitleFromPath(path: string): string {
  const extension = wikiExtension(path) ?? '';
  const base = path.split('/').at(-1) ?? path;
  const stem = extension ? base.slice(0, -extension.length) : base;
  const title = stem.replace(/[-_]+/g, ' ').trim();
  return title || stem;
}
