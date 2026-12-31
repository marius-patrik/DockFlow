import type { LibrarySource } from './music-library-sources';

export function dedupeLibrarySources(sources: readonly LibrarySource[]): LibrarySource[] {
  const seen = new Set<string>();
  const out: LibrarySource[] = [];
  for (const source of sources) {
    const key = `${source.kind}:${source.location.replace(/\/+$/, '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(source);
  }
  return out;
}
