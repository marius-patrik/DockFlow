import type { TiptapNode } from '../document-types';
import {
  CITATION_STYLES,
  type CitationOptions,
  type CitationStyle,
  formatCitation,
  normalizeSource,
  walkNodes,
} from './references';

/**
 * Edit citation + convert citation to static text (Word parity §7).
 * Pure engine over the Tiptap JSON document: a citation node carries
 * its source record plus per-citation options (pages, suppress
 * author/year/title, prefix, suffix, style); editing rewrites those
 * attrs in place in a cloned document, and converting replaces the
 * node with a plain text node holding the formatted citation, so the
 * result no longer tracks the source (Word's "Convert citation to
 * static text"). Contract:
 * .agents/notes/requirements/document-references.md.
 */

const str = (value: unknown, max = 2000): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

export function normalizeCitationStyle(value: unknown): CitationStyle {
  return CITATION_STYLES.includes(value as CitationStyle) ? (value as CitationStyle) : 'apa';
}

/** Junk-tolerant per-citation options; unknown keys dropped, caps honoured. */
export function normalizeCitationOptions(value: unknown): Required<CitationOptions> {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    pages: str(v.pages, 100).trim(),
    suppressAuthor: v.suppressAuthor === true,
    suppressYear: v.suppressYear === true,
    suppressTitle: v.suppressTitle === true,
    prefix: str(v.prefix, 200).trim(),
    suffix: str(v.suffix, 200).trim(),
  };
}

/** Options stored on a citation node's attrs, normalised. */
export function citationOptionsFromAttrs(
  attrs: Record<string, unknown> | undefined,
): Required<CitationOptions> {
  return normalizeCitationOptions(attrs);
}

/**
 * Which citations an edit/convert applies to: by 0-based position
 * among citation nodes in document order and/or by source id.
 * Omitted selector = every citation.
 */
export interface CitationSelector {
  indexes?: number[];
  sourceIds?: string[];
}

function selected(
  selector: CitationSelector | undefined,
  index: number,
  sourceId: string,
): boolean {
  if (!selector) return true;
  if (selector.indexes?.includes(index)) return true;
  if (selector.sourceIds?.includes(sourceId)) return true;
  return false;
}

/** Formatted display text for one citation node's attrs. */
export function citationDisplayText(
  attrs: Record<string, unknown> | undefined,
  number = 1,
  styleOverride?: CitationStyle,
): string {
  const options = citationOptionsFromAttrs(attrs);
  return formatCitation(
    normalizeSource(attrs?.source),
    styleOverride ?? normalizeCitationStyle(attrs?.style),
    {
      ...(options.pages ? { pages: options.pages } : {}),
      suppressAuthor: options.suppressAuthor,
      suppressYear: options.suppressYear,
      suppressTitle: options.suppressTitle,
      ...(options.prefix ? { prefix: options.prefix } : {}),
      ...(options.suffix ? { suffix: options.suffix } : {}),
    },
    number,
  );
}

/**
 * IEEE-style numbering: 1-based, by first-citation order of source id
 * across the whole document (same order bibliographyEntries uses), so
 * repeated citations of one source share its number.
 */
function citationNumbers(doc: TiptapNode): Map<string, number> {
  const numbers = new Map<string, number>();
  walkNodes(doc, (node) => {
    if (node.type !== 'citation') return;
    const id = normalizeSource(node.attrs?.source).id;
    if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
  });
  return numbers;
}

export interface CitationPatch extends Partial<CitationOptions> {
  style?: CitationStyle;
}

/**
 * Edit citation options (pages, suppress author/year/title,
 * prefix/suffix, style) on the selected citations. Empty string
 * clears pages/prefix/suffix. The input document is not mutated.
 */
export function editCitations(
  doc: TiptapNode,
  patch: CitationPatch,
  selector?: CitationSelector,
): { doc: TiptapNode; edited: number } {
  const next = JSON.parse(JSON.stringify(doc)) as TiptapNode;
  let edited = 0;
  let index = 0;
  walkNodes(next, (node) => {
    if (node.type !== 'citation') return;
    const at = index++;
    const sourceId = normalizeSource(node.attrs?.source).id;
    if (!selected(selector, at, sourceId)) return;
    const merged = normalizeCitationOptions({
      ...citationOptionsFromAttrs(node.attrs),
      ...patch,
    });
    node.attrs = {
      ...(node.attrs ?? {}),
      ...merged,
      style: patch.style
        ? normalizeCitationStyle(patch.style)
        : normalizeCitationStyle(node.attrs?.style),
    };
    edited += 1;
  });
  return { doc: next, edited };
}

/**
 * Convert the selected citations to static text: each citation node
 * becomes a text node with its formatted citation (options applied,
 * IEEE number from first-citation order). Converted citations no
 * longer contribute their source to collectSources/bibliography.
 * The input document is not mutated.
 */
export function convertCitationsToStaticText(
  doc: TiptapNode,
  selector?: CitationSelector,
  styleOverride?: CitationStyle,
): { doc: TiptapNode; converted: number; texts: string[] } {
  const numbers = citationNumbers(doc);
  const texts: string[] = [];
  let index = 0;
  const convert = (node: TiptapNode): TiptapNode => {
    if (node.type === 'citation') {
      const at = index++;
      const sourceId = normalizeSource(node.attrs?.source).id;
      if (selected(selector, at, sourceId)) {
        const text = citationDisplayText(node.attrs, numbers.get(sourceId) ?? 1, styleOverride);
        texts.push(text);
        return { type: 'text', text };
      }
      return node;
    }
    if (!node.content) return node;
    return { ...node, content: node.content.map(convert) };
  };
  const next = convert(JSON.parse(JSON.stringify(doc)) as TiptapNode);
  return { doc: next, converted: texts.length, texts };
}
