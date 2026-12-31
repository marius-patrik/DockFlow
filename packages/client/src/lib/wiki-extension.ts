import { WIKI_EXTENSIONS } from '@dockflow/lib/github-wiki';

export function wikiExtension(path: string): string | null {
  const lower = path.toLowerCase();
  return WIKI_EXTENSIONS.find((extension) => lower.endsWith(extension)) ?? null;
}
