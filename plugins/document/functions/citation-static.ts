import type { TiptapNode } from '@dockflow/lib/document-types';
import {
  CITATION_STYLES,
  type CitationOptions,
  type CitationStyle,
  formatCitation,
  normalizeSource,
} from './references';

/**
 * Convert citation to static text (Word parity §7, Citations &
 * Bibliography): a live `citation` inline atom becomes an ordinary
 * text node carrying the formatted citation, so later style/source
 * edits no longer rewrite it. Pure engine over the Tiptap JSON
 * document; the input document is never mutated.
 * Contract: .agents/requirements/document-references.md.
 *
 * Selection: `sourceIds` and/or `occurrences` (0-based, in document
 * order) restrict which citations convert; when both are given a
 * citation must match both. An explicitly empty list converts
 * nothing. Omitting both converts every citation.
 *
 * Style resolution per citation: explicit `style` option, then the
 * node's own `style` attr, then APA. IEEE numbers follow
 * first-citation order of distinct sources across the whole
 * document, so a partial conversion keeps the numbers a full
 * conversion (and the derived bibliography) would show.
 *
 * A `documentBibliography` block is left in place and counted in
 * the result: it derives from live citations, so the caller can
 * warn that converting the last citation empties it.
 */

export interface CitationStaticOptions {
  style?: CitationStyle;
  sourceIds?: readonly string[];
  occurrences?: readonly number[];
}

export interface ConvertedCitation {
  occurrence: number;
  sourceId: string;
  style: CitationStyle;
  text: string;
}

export interface CitationStaticResult {
  doc: TiptapNode;
  converted: ConvertedCitation[];
  remainingCitations: number;
  bibliographyNodes: number;
}

const str = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

function resolveStyle(node: TiptapNode, override?: CitationStyle): CitationStyle {
  if (override && CITATION_STYLES.includes(override)) return override;
  const own = node.attrs?.style;
  return CITATION_STYLES.includes(own as CitationStyle) ? (own as CitationStyle) : 'apa';
}

function citationOptions(node: TiptapNode): CitationOptions {
  const attrs = node.attrs ?? {};
  const options: CitationOptions = {};
  const pages = str(attrs.pages, 100);
  if (pages) options.pages = pages;
  if (attrs.suppressAuthor === true) options.suppressAuthor = true;
  if (attrs.suppressYear === true) options.suppressYear = true;
  if (attrs.suppressTitle === true) options.suppressTitle = true;
  const prefix = str(attrs.prefix, 500);
  if (prefix) options.prefix = prefix;
  const suffix = str(attrs.suffix, 500);
  if (suffix) options.suffix = suffix;
  return options;
}

/** Formatted static text for one citation node; null for other nodes. */
export function citationNodeStaticText(
  node: TiptapNode,
  styleOverride?: CitationStyle,
  number = 1,
): ConvertedCitation | null {
  if (node.type !== 'citation') return null;
  const source = normalizeSource(node.attrs?.source);
  const style = resolveStyle(node, styleOverride);
  return {
    occurrence: -1,
    sourceId: source.id,
    style,
    text: formatCitation(source, style, citationOptions(node), number),
  };
}

/** Junk-tolerant normaliser for options crossing a boundary. */
export function normalizeCitationStaticOptions(value: unknown): CitationStaticOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  const options: CitationStaticOptions = {};
  if (CITATION_STYLES.includes(v.style as CitationStyle)) {
    options.style = v.style as CitationStyle;
  }
  if (Array.isArray(v.sourceIds)) {
    options.sourceIds = v.sourceIds
      .map((id) => str(id, 100))
      .filter(Boolean)
      .slice(0, 1000);
  }
  if (Array.isArray(v.occurrences)) {
    options.occurrences = v.occurrences
      .map((n) => (typeof n === 'number' ? n : Number(n)))
      .filter((n) => Number.isInteger(n) && n >= 0)
      .slice(0, 1000);
  }
  return options;
}

function cloneNode(node: TiptapNode): TiptapNode {
  const clone: TiptapNode = { type: node.type };
  if (node.attrs) clone.attrs = JSON.parse(JSON.stringify(node.attrs)) as Record<string, unknown>;
  if (node.text !== undefined) clone.text = node.text;
  if (node.marks) {
    clone.marks = JSON.parse(JSON.stringify(node.marks)) as NonNullable<TiptapNode['marks']>;
  }
  if (node.content) clone.content = node.content.map(cloneNode);
  return clone;
}

/** IEEE-style number per source id: first-citation order, distinct sources. */
function sourceNumbers(doc: TiptapNode): Map<string, number> {
  const numbers = new Map<string, number>();
  const visit = (node: TiptapNode): void => {
    if (node.type === 'citation') {
      const id = normalizeSource(node.attrs?.source).id;
      if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
    }
    for (const child of node.content ?? []) visit(child);
  };
  visit(doc);
  return numbers;
}

export function convertCitationsToStaticText(
  doc: TiptapNode,
  options: CitationStaticOptions = {},
): CitationStaticResult {
  const numbers = sourceNumbers(doc);
  const converted: ConvertedCitation[] = [];
  let occurrence = 0;
  let remainingCitations = 0;
  let bibliographyNodes = 0;

  const selected = (sourceId: string, at: number): boolean => {
    if (options.sourceIds && !options.sourceIds.includes(sourceId)) return false;
    if (options.occurrences && !options.occurrences.includes(at)) return false;
    return true;
  };

  const visit = (node: TiptapNode): TiptapNode => {
    if (node.type === 'documentBibliography') bibliographyNodes += 1;
    if (node.type === 'citation') {
      const at = occurrence;
      occurrence += 1;
      const sourceId = normalizeSource(node.attrs?.source).id;
      if (!selected(sourceId, at)) {
        remainingCitations += 1;
        return cloneNode(node);
      }
      const entry = citationNodeStaticText(node, options.style, numbers.get(sourceId) ?? 1);
      if (!entry?.text) {
        remainingCitations += 1;
        return cloneNode(node);
      }
      converted.push({ ...entry, occurrence: at });
      const textNode: TiptapNode = { type: 'text', text: entry.text };
      if (node.marks?.length) {
        textNode.marks = JSON.parse(JSON.stringify(node.marks)) as NonNullable<TiptapNode['marks']>;
      }
      return textNode;
    }
    const { content, ...rest } = node;
    const clone = cloneNode(rest);
    if (content) clone.content = content.map(visit);
    return clone;
  };

  return { doc: visit(doc), converted, remainingCitations, bibliographyNodes };
}
