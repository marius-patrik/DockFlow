import type { OutlineEntry } from './view';

/** Navigation-pane search over headings + body (diacritics-folded). */
export function navigationSearch(entries: OutlineEntry[], query: string) {
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const q = fold(query.trim());
  if (!q) return { headings: entries.filter((e) => e.level > 0), results: [] as OutlineEntry[] };
  return {
    headings: entries.filter((e) => e.level > 0 && fold(e.text).includes(q)),
    results: entries.filter((e) => fold(e.text).includes(q)),
  };
}
