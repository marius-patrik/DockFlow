import type { TiptapNode } from '@dockflow/lib/document-types';
import { foldText, normalizeIndexMark } from './references';

/**
 * Mark all occurrences (Word parity §7 Index): insert an `indexMark`
 * atom after every occurrence of a term in the document text, the way
 * Word's Mark Index Entry → Mark All (and AutoMark from a concordance
 * file) does. `concordanceMarks` in references.ts only counts
 * occurrences; this is the document transform. Pure over Tiptap JSON:
 * the input is never mutated, text and text marks are preserved
 * verbatim, and re-running is idempotent — an occurrence already
 * followed (or preceded) by a matching mark is reported as skipped,
 * never double-marked. Index entries stay derived by
 * collectIndexMarks/buildIndex in references.ts.
 * Contract: .agents/requirements/document-references.md.
 */

const str = (value: unknown, max = 500): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

export interface MarkAllOptions {
  /** Index main entry; defaults to the searched term. */
  main: string;
  /** Index subentry. */
  sub: string;
  crossReference: string;
  pageRange: boolean;
  /** Word default: only whole-word occurrences are marked. */
  wholeWord: boolean;
  matchCase: boolean;
  /** When false (default), "kun" also marks "kůň". */
  matchDiacritics: boolean;
  /** Subtrees never searched; code stays unmarked by default. */
  skipNodeTypes: string[];
}

export const DEFAULT_MARK_ALL_OPTIONS: Omit<MarkAllOptions, 'main'> = {
  sub: '',
  crossReference: '',
  pageRange: false,
  wholeWord: true,
  matchCase: false,
  matchDiacritics: false,
  skipNodeTypes: ['codeBlock'],
};

/** Junk-tolerant: unknown keys dropped, caps honoured, term is the main entry fallback. */
export function normalizeMarkAllOptions(value: unknown, term = ''): MarkAllOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  const skip = Array.isArray(v.skipNodeTypes)
    ? v.skipNodeTypes
        .map((entry) => str(entry, 100))
        .filter(Boolean)
        .slice(0, 50)
    : [...DEFAULT_MARK_ALL_OPTIONS.skipNodeTypes];
  return {
    main: str(v.main).trim() || str(term).trim(),
    sub: str(v.sub).trim(),
    crossReference: str(v.crossReference).trim(),
    pageRange: v.pageRange === true,
    wholeWord: v.wholeWord !== false,
    matchCase: v.matchCase === true,
    matchDiacritics: v.matchDiacritics === true,
    skipNodeTypes: skip,
  };
}

export interface MarkAllResult {
  doc: TiptapNode;
  term: string;
  main: string;
  sub: string;
  /** Occurrences that received a new indexMark. */
  marked: number;
  /** Occurrences already carrying a matching mark; left untouched. */
  skippedAlreadyMarked: number;
  /** marked + skippedAlreadyMarked. */
  occurrences: number;
}

interface NormalizedText {
  text: string;
  /** Per UTF-16 unit of `text`: original offset where that unit starts. */
  starts: number[];
  /** Per UTF-16 unit of `text`: original offset just past that unit. */
  ends: number[];
}

function normalizeForSearch(
  text: string,
  options: Pick<MarkAllOptions, 'matchCase' | 'matchDiacritics'>,
): NormalizedText {
  let out = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const codePoint of text) {
    let piece = codePoint;
    if (!options.matchDiacritics) {
      piece = piece.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    if (!options.matchCase) piece = piece.toLowerCase();
    for (let i = 0; i < piece.length; i += 1) {
      starts.push(offset);
      ends.push(offset + codePoint.length);
    }
    out += piece;
    offset += codePoint.length;
  }
  return { text: out, starts, ends };
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

function isWholeWord(text: string, start: number, end: number, term: string): boolean {
  const first = [...term][0] ?? '';
  const last = [...term].at(-1) ?? '';
  if (WORD_CHAR.test(first) && start > 0 && WORD_CHAR.test(text[start - 1] ?? '')) return false;
  if (WORD_CHAR.test(last) && end < text.length && WORD_CHAR.test(text[end] ?? '')) return false;
  return true;
}

/** Non-overlapping occurrence ranges [start, end) in original offsets. */
function occurrenceRanges(
  text: string,
  term: string,
  options: MarkAllOptions,
): Array<{ start: number; end: number }> {
  const haystack = normalizeForSearch(text, options);
  const needle = normalizeForSearch(term, options).text;
  if (!needle) return [];
  const ranges: Array<{ start: number; end: number }> = [];
  let at = haystack.text.indexOf(needle);
  while (at >= 0) {
    const start = haystack.starts[at] ?? 0;
    const end = haystack.ends[at + needle.length - 1] ?? text.length;
    if (!options.wholeWord || isWholeWord(text, start, end, term)) {
      ranges.push({ start, end });
      at = haystack.text.indexOf(needle, at + needle.length);
    } else {
      at = haystack.text.indexOf(needle, at + 1);
    }
  }
  return ranges;
}

function isMatchingMark(node: TiptapNode | undefined, options: MarkAllOptions): boolean {
  if (node?.type !== 'indexMark') return false;
  const mark = normalizeIndexMark(node.attrs);
  return (
    foldText(mark.main) === foldText(options.main) && foldText(mark.sub) === foldText(options.sub)
  );
}

/** Only whitespace/punctuation between the occurrence and its mark. */
const GAP = /^[\s\p{P}]*$/u;

interface TransformState {
  marked: number;
  skippedAlreadyMarked: number;
}

function splitTextNode(
  node: TiptapNode,
  siblings: TiptapNode[],
  index: number,
  term: string,
  options: MarkAllOptions,
  state: TransformState,
): TiptapNode[] {
  const text = node.text ?? '';
  const ranges = occurrenceRanges(text, term, options);
  if (ranges.length === 0) return [node];
  const out: TiptapNode[] = [];
  let cursor = 0;
  const pushText = (from: number, to: number) => {
    if (to <= from) return;
    const segment: TiptapNode = { type: 'text', text: text.slice(from, to) };
    if (node.marks) segment.marks = node.marks.map((mark) => ({ ...mark }));
    out.push(segment);
  };
  for (const range of ranges) {
    const after = text.slice(range.end);
    const before = text.slice(0, range.start);
    const already =
      (isMatchingMark(siblings[index + 1], options) && GAP.test(after)) ||
      (isMatchingMark(siblings[index - 1], options) && GAP.test(before));
    if (already) {
      state.skippedAlreadyMarked += 1;
      continue;
    }
    pushText(cursor, range.start);
    pushText(range.start, range.end);
    out.push({
      type: 'indexMark',
      attrs: {
        main: options.main,
        sub: options.sub,
        crossReference: options.crossReference,
        pageRange: options.pageRange,
      },
    });
    cursor = range.end;
    state.marked += 1;
  }
  if (cursor === 0 && out.length === 0) return [node];
  pushText(cursor, text.length);
  return out;
}

function transformNode(
  node: TiptapNode,
  term: string,
  options: MarkAllOptions,
  state: TransformState,
): TiptapNode {
  if (options.skipNodeTypes.includes(node.type) || !node.content) return node;
  let changed = false;
  const content: TiptapNode[] = [];
  node.content.forEach((child, index) => {
    if (child.type === 'text') {
      const pieces = splitTextNode(child, node.content ?? [], index, term, options, state);
      if (pieces.length !== 1 || pieces[0] !== child) changed = true;
      content.push(...pieces);
    } else {
      const next = transformNode(child, term, options, state);
      if (next !== child) changed = true;
      content.push(next);
    }
  });
  return changed ? { ...node, content } : node;
}

/**
 * Mark every occurrence of `term` in the document. An empty term or an
 * empty main entry is a no-op (the original document is returned), so
 * a half-filled dialog can never spray empty index marks.
 */
export function markAllOccurrences(
  doc: TiptapNode,
  term: unknown,
  optionsValue?: unknown,
): MarkAllResult {
  const searched = str(term).trim();
  const options = normalizeMarkAllOptions(optionsValue, searched);
  const base = { term: searched, main: options.main, sub: options.sub };
  if (!searched || !options.main) {
    return { doc, ...base, marked: 0, skippedAlreadyMarked: 0, occurrences: 0 };
  }
  const state: TransformState = { marked: 0, skippedAlreadyMarked: 0 };
  const next = transformNode(doc, searched, options, state);
  return {
    doc: next,
    ...base,
    marked: state.marked,
    skippedAlreadyMarked: state.skippedAlreadyMarked,
    occurrences: state.marked + state.skippedAlreadyMarked,
  };
}

export interface ConcordanceEntry {
  term: string;
  main: string;
  sub: string;
}

/**
 * Word concordance file lines: `term`, `term<TAB>main`, or
 * `term<TAB>main:sub` (the subentry after the colon, as Word writes
 * it). Blank lines drop; exact duplicates collapse so applying a file
 * twice stays idempotent.
 */
export function parseConcordance(value: unknown): ConcordanceEntry[] {
  const entries: ConcordanceEntry[] = [];
  const seen = new Set<string>();
  for (const line of str(value, 100_000).split(/\r?\n/)) {
    const [rawTerm, rawEntry] = line.split('\t').map((part) => part.trim());
    const term = str(rawTerm).trim();
    if (!term) continue;
    const entry = str(rawEntry).trim();
    const colon = entry.indexOf(':');
    const main = (colon >= 0 ? entry.slice(0, colon) : entry).trim() || term;
    const sub = colon >= 0 ? entry.slice(colon + 1).trim() : '';
    const key = `${foldText(term)}\u0000${foldText(main)}\u0000${foldText(sub)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ term, main, sub });
  }
  return entries;
}

export interface MarkAllConcordanceResult {
  doc: TiptapNode;
  results: MarkAllResult[];
  marked: number;
  skippedAlreadyMarked: number;
  occurrences: number;
}

/** AutoMark: apply every concordance entry in file order. */
export function markAllConcordance(
  doc: TiptapNode,
  concordance: unknown,
  optionsValue?: unknown,
): MarkAllConcordanceResult {
  let current = doc;
  const results: MarkAllResult[] = [];
  for (const entry of parseConcordance(concordance)) {
    const shared = (optionsValue ?? {}) as Record<string, unknown>;
    const result = markAllOccurrences(current, entry.term, {
      ...shared,
      main: entry.main,
      sub: entry.sub,
    });
    current = result.doc;
    results.push(result);
  }
  return {
    doc: current,
    results,
    marked: results.reduce((sum, result) => sum + result.marked, 0),
    skippedAlreadyMarked: results.reduce((sum, result) => sum + result.skippedAlreadyMarked, 0),
    occurrences: results.reduce((sum, result) => sum + result.occurrences, 0),
  };
}
