import type { WorkspaceSearchOptions } from './search-options';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * JavaScript equivalent of the ripgrep query, for replace + highlight.
 * Throws on an invalid user regex so callers can surface it plainly.
 * Whole-word uses \b boundaries (ripgrep --word-regexp semantics).
 */
export function buildSearchRegex(query: string, options: WorkspaceSearchOptions): RegExp {
  const source = options.regex ? query : escapeRegExp(query);
  const wrapped = options.wholeWord ? `\\b(?:${source})\\b` : source;
  return new RegExp(wrapped, options.caseSensitive ? 'g' : 'gi');
}
