import { expandReplacement } from '@dockflow/lib/document/expand-replacement';
import { findDocumentMatches } from '@dockflow/lib/document/find-document-matches';
import {
  DEFAULT_FIND_OPTIONS,
  type DocumentFindOptions,
} from '@dockflow/lib/document/find-replace';

/** Replace every match in plain text; returns the new text + count. */
export function replaceDocumentMatches(
  text: string,
  query: string,
  replacement: string,
  options: DocumentFindOptions = DEFAULT_FIND_OPTIONS,
): { text: string; count: number } {
  const matches = findDocumentMatches(text, query, options);
  let out = '';
  let cursor = 0;
  for (const match of matches) {
    out += text.slice(cursor, match.start);
    out += expandReplacement(replacement, match);
    cursor = match.end;
  }
  out += text.slice(cursor);
  return { text: out, count: matches.length };
}
