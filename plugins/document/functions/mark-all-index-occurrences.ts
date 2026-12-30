import type { TiptapNode } from '@dockflow/lib/document-types';
import { foldText, type IndexMark, normalizeIndexMark } from './references';

/**
 * Index "Mark All" (Word parity §7, References > Index): insert an
 * `indexMark` (XE) node after every occurrence of a term in the main
 * document story. Pure engine over the Tiptap JSON document; the
 * References bar button wiring remains. Generated reference blocks
 * (TOC / bibliography / index / authorities), code blocks and
 * header/footer subtrees are never marked, an occurrence already
 * followed by the same index mark is left alone, and invalid requests
 * refuse by name with the document unchanged.
 */

export interface MarkAllIndexOptions {
  /** Text to find in the document. */
  term: string;
  /** Index entry main heading; defaults to the term. */
  main?: string;
  sub?: string;
  crossReference?: string;
  pageRange?: boolean;
  /** Default false (Word's Mark All is case-insensitive unless asked). */
  matchCase?: boolean;
  /** Default true: "cat" does not mark inside "catalogue". */
  wholeWord?: boolean;
  /** Default false: "zlutoucky" only matches "žluťoučký" when enabled. */
  ignoreDiacritics?: boolean;
  /** Default false: mark only the first occurrence in each block. */
  firstPerBlock?: boolean;
}

export interface MarkAllIndexResult {
  doc: TiptapNode;
  /** Occurrences that received a new index mark. */
  marked: number;
  /** Occurrences already followed by the same index mark. */
  alreadyMarked: number;
  /** Total occurrences found (marked + alreadyMarked + skipped by firstPerBlock). */
  occurrences: number;
  /** Named refusals; non-empty means the document is unchanged. */
  issues: string[];
}

const SKIP_SUBTREES = new Set([
  'documentToc',
  'documentBibliography',
  'documentIndex',
  'documentAuthorities',
  'codeBlock',
  'header',
  'footer',
]);

const BLOCK_TYPES = new Set([
  'paragraph',
  'heading',
  'listItem',
  'tableCell',
  'tableHeader',
  'blockquote',
]);

const WORD_CHAR = /[\p{L}\p{N}_]/u;

function validate(options: MarkAllIndexOptions): { mark: IndexMark; issues: string[] } {
  const issues: string[] = [];
  const term = typeof options.term === 'string' ? options.term : '';
  if (!term.trim()) issues.push('term-empty: Mark All needs a non-empty term');
  if (/[\r\n]/.test(term)) issues.push('term-multiline: Mark All term must be a single line');
  const mark = normalizeIndexMark({
    main: options.main?.trim() ? options.main : term,
    sub: options.sub ?? '',
    crossReference: options.crossReference ?? '',
    pageRange: options.pageRange === true,
  });
  if (!mark.main.trim()) issues.push('main-empty: index entry needs a main heading');
  if (mark.crossReference && mark.pageRange) {
    issues.push('cross-reference-page-range: choose a cross-reference or a page range, not both');
  }
  return { mark, issues };
}

/** Fold text for comparison, keeping a map back to original offsets. */
function foldWithMap(
  text: string,
  matchCase: boolean,
  ignoreDiacritics: boolean,
): { folded: string; start: number[]; end: number[] } {
  let folded = '';
  const start: number[] = [];
  const end: number[] = [];
  let offset = 0;
  for (const char of text) {
    let piece = ignoreDiacritics ? foldText(char) : char;
    if (!matchCase) piece = piece.toLowerCase();
    for (let i = 0; i < piece.length; i += 1) {
      start.push(offset);
      end.push(offset + char.length);
    }
    folded += piece;
    offset += char.length;
  }
  return { folded, start, end };
}

interface Occurrence {
  from: number;
  to: number;
}

function findOccurrences(text: string, options: MarkAllIndexOptions): Occurrence[] {
  const matchCase = options.matchCase === true;
  const ignoreDiacritics = options.ignoreDiacritics === true;
  const { folded, start, end } = foldWithMap(text, matchCase, ignoreDiacritics);
  const needle = foldWithMap(options.term, matchCase, ignoreDiacritics).folded;
  if (!needle) return [];
  const found: Occurrence[] = [];
  let at = folded.indexOf(needle);
  while (at >= 0) {
    const from = start[at] ?? 0;
    const to = end[at + needle.length - 1] ?? text.length;
    const wholeWord = options.wholeWord !== false;
    const beforeOk =
      !wholeWord ||
      !WORD_CHAR.test(options.term.charAt(0)) ||
      from === 0 ||
      !WORD_CHAR.test(text.charAt(from - 1));
    const afterOk =
      !wholeWord ||
      !WORD_CHAR.test(options.term.charAt(options.term.length - 1)) ||
      to >= text.length ||
      !WORD_CHAR.test(text.charAt(to));
    if (beforeOk && afterOk) found.push({ from, to });
    at = folded.indexOf(needle, at + Math.max(1, needle.length));
  }
  return found;
}

function sameMark(node: TiptapNode | undefined, mark: IndexMark): boolean {
  if (node?.type !== 'indexMark') return false;
  const existing = normalizeIndexMark(node.attrs);
  return (
    foldText(existing.main) === foldText(mark.main) &&
    foldText(existing.sub) === foldText(mark.sub) &&
    foldText(existing.crossReference) === foldText(mark.crossReference) &&
    existing.pageRange === mark.pageRange
  );
}

export function markAllIndexOccurrences(
  doc: TiptapNode,
  options: MarkAllIndexOptions,
): MarkAllIndexResult {
  const { mark, issues } = validate(options);
  if (issues.length > 0) {
    return { doc, marked: 0, alreadyMarked: 0, occurrences: 0, issues };
  }
  const next = JSON.parse(JSON.stringify(doc)) as TiptapNode;
  let marked = 0;
  let alreadyMarked = 0;
  let occurrences = 0;
  // One flag per enclosing block, innermost last, for firstPerBlock.
  const blockStack: boolean[] = [];

  const visit = (node: TiptapNode): void => {
    if (SKIP_SUBTREES.has(node.type)) return;
    const isBlock = BLOCK_TYPES.has(node.type);
    if (isBlock) blockStack.push(false);
    if (node.content) {
      const rebuilt: TiptapNode[] = [];
      node.content.forEach((child, index) => {
        if (child.type !== 'text' || !child.text) {
          rebuilt.push(child);
          visit(child);
          return;
        }
        const hits = findOccurrences(child.text, options);
        if (hits.length === 0) {
          rebuilt.push(child);
          return;
        }
        let cursor = 0;
        hits.forEach((hit, hitIndex) => {
          occurrences += 1;
          const atTextEnd = hit.to >= (child.text?.length ?? 0);
          const duplicate =
            atTextEnd && hitIndex === hits.length - 1 && sameMark(node.content?.[index + 1], mark);
          const blockDone =
            options.firstPerBlock === true && blockStack[blockStack.length - 1] === true;
          if (hit.from > cursor) {
            rebuilt.push({ ...child, text: child.text?.slice(cursor, hit.from) });
          }
          rebuilt.push({ ...child, text: child.text?.slice(hit.from, hit.to) });
          cursor = hit.to;
          if (duplicate) {
            alreadyMarked += 1;
          } else if (!blockDone) {
            rebuilt.push({ type: 'indexMark', attrs: { ...mark } });
            marked += 1;
          }
          if (blockStack.length > 0) blockStack[blockStack.length - 1] = true;
        });
        if (cursor < child.text.length) {
          rebuilt.push({ ...child, text: child.text.slice(cursor) });
        }
      });
      node.content = rebuilt;
    }
    if (isBlock) blockStack.pop();
  };
  visit(next);
  return { doc: next, marked, alreadyMarked, occurrences, issues: [] };
}
