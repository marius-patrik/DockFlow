import type { TiptapNode } from '@dockflow/lib/document-types';
import { documentNodeText } from './document-node-text';
import { foldText } from './fold-text';

/**
 * Mark all occurrences: returns index marks for every occurrence of
 * `term` in the document text (diacritics-insensitive), plus the
 * concordance form (lines "term" or "term<TAB>entry").
 */
export function concordanceMarks(
  doc: TiptapNode,
  concordance: string,
): Array<{ term: string; entry: string; occurrences: number }> {
  const text = foldText(documentNodeText(doc));
  return concordance
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [term, entry] = line.split('\t').map((part) => part.trim());
      const needle = foldText(term ?? '');
      let occurrences = 0;
      let at = needle ? text.indexOf(needle) : -1;
      while (at >= 0) {
        occurrences += 1;
        at = text.indexOf(needle, at + needle.length);
      }
      return { term: term ?? '', entry: entry || term || '', occurrences };
    })
    .filter((row) => row.term);
}
