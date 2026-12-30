/**
 * 1-based line of the first match for a code-search highlight: the
 * fragment's first non-empty line verbatim when present, else the
 * first line containing every query term. Null when not found (the
 * file may have changed since indexing).
 */
export function findHighlightLine(text: string, highlight: string): number | null {
  const needle = highlight.trim();
  if (!needle) return null;
  const lines = text.split('\n');
  const fragmentLine = needle
    .split('\n')
    .find((line) => line.trim().length > 2)
    ?.trim();
  if (fragmentLine) {
    const exact = lines.findIndex((line) => line.includes(fragmentLine));
    if (exact >= 0) return exact + 1;
  }
  const terms = needle
    .replace(/["']/g, ' ')
    .split(/\s+/)
    .filter((term) => term.length > 1 && !term.includes(':'));
  if (!terms.length) return null;
  const lower = terms.map((term) => term.toLowerCase());
  const index = lines.findIndex((line) => {
    const haystack = line.toLowerCase();
    return lower.every((term) => haystack.includes(term));
  });
  return index >= 0 ? index + 1 : null;
}
