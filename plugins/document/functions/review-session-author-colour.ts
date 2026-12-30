import { AUTHOR_COLOURS } from './review-session';

/** Deterministic per-author revision colour. */
export function authorColour(author: string): string {
  let hash = 0;
  for (const ch of author) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return AUTHOR_COLOURS[hash % AUTHOR_COLOURS.length] ?? '#c0392b';
}
