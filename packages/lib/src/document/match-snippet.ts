import type { DocumentFindMatch } from '@dockflow/lib/document/find-replace';

/** Context snippet around a match for the results list. */
export function matchSnippet(
  text: string,
  match: DocumentFindMatch,
  radius = 42,
): { before: string; found: string; after: string } {
  const start = Math.max(0, match.start - radius);
  const end = Math.min(text.length, match.end + radius);
  const clean = (value: string) => value.replace(/\s+/g, ' ');
  return {
    before: `${start > 0 ? '…' : ''}${clean(text.slice(start, match.start))}`,
    found: clean(match.text),
    after: `${clean(text.slice(match.end, end))}${end < text.length ? '…' : ''}`,
  };
}
