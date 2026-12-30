/**
 * Document References citation editing (Word parity §7 Citations):
 * Edit Citation (pages, suppress author/year/title, prefix/suffix) and
 * Convert Citation to Static Text over the `citation` nodes in a Tiptap
 * JSON document. Pure functions; the References bar and the
 * `document.references.citationEdit` procedure (auto-MCP) share this
 * module. Source records and bibliography generation stay in
 * `references.ts`; this module never edits a source, only one citation
 * instance's presentation options.
 */
import type { TiptapNode } from '@dockflow/lib/document-types';
import {
  CITATION_STYLES,
  type CitationOptions,
  type CitationStyle,
  formatCitation,
  normalizeSource,
  type SourceRecord,
} from './references';

export interface CitationEditOptions {
  pages: string;
  suppressAuthor: boolean;
  suppressYear: boolean;
  suppressTitle: boolean;
  prefix: string;
  suffix: string;
}

/** A patch: absent keys keep the current value, `null` clears text fields. */
export interface CitationEditPatch {
  pages?: string | null;
  suppressAuthor?: boolean;
  suppressYear?: boolean;
  suppressTitle?: boolean;
  prefix?: string | null;
  suffix?: string | null;
}

/** Which citation instance to act on, in document order. */
export type CitationSelector = { index: number } | { sourceId: string; occurrence?: number };

export interface CitationInstance {
  /** 0-based position among all citation nodes, document order. */
  index: number;
  source: SourceRecord;
  style: CitationStyle;
  options: CitationEditOptions;
  /** 1-based number by first-citation order of distinct sources (IEEE). */
  number: number;
  /** Rendered citation text with the current options applied. */
  text: string;
}

export interface CitationEditIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export type CitationEditResult =
  | { ok: true; doc: TiptapNode; citation: CitationInstance; issues: CitationEditIssue[] }
  | { ok: false; doc: TiptapNode; citation: null; issues: CitationEditIssue[] };

export type CitationConvertResult =
  | { ok: true; doc: TiptapNode; text: string; issues: CitationEditIssue[] }
  | { ok: false; doc: TiptapNode; text: null; issues: CitationEditIssue[] };

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const flag = (value: unknown): boolean => value === true || value === 'true';

export function normalizeCitationOptions(value: unknown): CitationEditOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    pages: text(v.pages, 100),
    suppressAuthor: flag(v.suppressAuthor),
    suppressYear: flag(v.suppressYear),
    suppressTitle: flag(v.suppressTitle),
    prefix: text(v.prefix, 200),
    suffix: text(v.suffix, 200),
  };
}

const PAGE_TOKEN = /^[A-Za-z0-9]+(?:\s*[-–—]\s*[A-Za-z0-9]+)?$/;

/**
 * Named validation for one citation's edit options. Errors block an
 * edit (fail-closed, document unchanged); warnings apply but are named
 * so the caller can surface them instead of silently dropping intent.
 */
export function validateCitationOptions(
  options: CitationEditOptions,
  style: CitationStyle,
  source?: SourceRecord,
): CitationEditIssue[] {
  const issues: CitationEditIssue[] = [];
  if (options.pages) {
    for (const token of options.pages.split(',')) {
      const part = token.trim();
      if (!PAGE_TOKEN.test(part)) {
        issues.push({
          code: 'invalid-pages',
          severity: 'error',
          message: `Pages "${options.pages}" is not a page, range, or comma list of them.`,
        });
        break;
      }
      const range = part.split(/\s*[-–—]\s*/);
      if (
        range.length === 2 &&
        /^\d+$/.test(range[0] ?? '') &&
        /^\d+$/.test(range[1] ?? '') &&
        Number(range[0]) > Number(range[1])
      ) {
        issues.push({
          code: 'reversed-page-range',
          severity: 'error',
          message: `Page range "${part}" ends before it starts.`,
        });
        break;
      }
    }
  }
  if (style === 'ieee') {
    if (options.suppressAuthor || options.suppressYear || options.suppressTitle || options.pages) {
      issues.push({
        code: 'ieee-options-ignored',
        severity: 'warning',
        message:
          'IEEE citations render as a bracketed number; pages and suppress options do not show.',
      });
    }
  } else if (
    options.suppressAuthor &&
    options.suppressYear &&
    options.suppressTitle &&
    !options.pages &&
    !options.prefix &&
    !options.suffix
  ) {
    issues.push({
      code: 'empty-citation',
      severity: 'error',
      message:
        'Suppressing author, year, and title with no pages, prefix, or suffix leaves an empty citation.',
    });
  }
  if (source && source.authors.length === 0 && options.suppressTitle && !options.suppressAuthor) {
    issues.push({
      code: 'suppress-title-no-author',
      severity: 'warning',
      message: 'This source has no author, so suppressing the title leaves only the year.',
    });
  }
  return issues;
}

function styleOf(attrs: Record<string, unknown> | undefined): CitationStyle {
  return CITATION_STYLES.includes(attrs?.style as CitationStyle)
    ? (attrs?.style as CitationStyle)
    : 'apa';
}

function toFormatOptions(options: CitationEditOptions): CitationOptions {
  return {
    ...(options.pages ? { pages: options.pages } : {}),
    suppressAuthor: options.suppressAuthor,
    suppressYear: options.suppressYear,
    suppressTitle: options.suppressTitle,
    ...(options.prefix ? { prefix: options.prefix } : {}),
    ...(options.suffix ? { suffix: options.suffix } : {}),
  };
}

interface LocatedCitation {
  node: TiptapNode;
  parent: TiptapNode | null;
  childIndex: number;
  instance: CitationInstance;
}

function locateCitations(doc: TiptapNode): LocatedCitation[] {
  const located: LocatedCitation[] = [];
  const numbers = new Map<string, number>();
  const walk = (node: TiptapNode, parent: TiptapNode | null, childIndex: number): void => {
    if (node.type === 'citation') {
      const source = normalizeSource(node.attrs?.source);
      if (!numbers.has(source.id)) numbers.set(source.id, numbers.size + 1);
      const style = styleOf(node.attrs);
      const options = normalizeCitationOptions(node.attrs);
      const number = numbers.get(source.id) ?? 1;
      located.push({
        node,
        parent,
        childIndex,
        instance: {
          index: located.length,
          source,
          style,
          options,
          number,
          text: formatCitation(source, style, toFormatOptions(options), number),
        },
      });
    }
    (node.content ?? []).forEach((child, i) => {
      walk(child, node, i);
    });
  };
  walk(doc, null, -1);
  return located;
}

/** Every citation instance in document order, rendered with its options. */
export function collectCitationInstances(doc: TiptapNode): CitationInstance[] {
  return locateCitations(doc).map((located) => located.instance);
}

function select(located: LocatedCitation[], selector: CitationSelector): LocatedCitation | null {
  if ('index' in selector) {
    return Number.isInteger(selector.index) ? (located[selector.index] ?? null) : null;
  }
  const occurrence = selector.occurrence ?? 0;
  if (!Number.isInteger(occurrence) || occurrence < 0) return null;
  return (
    located.filter((entry) => entry.instance.source.id === selector.sourceId)[occurrence] ?? null
  );
}

const notFound = (selector: CitationSelector): CitationEditIssue => ({
  code: 'citation-not-found',
  severity: 'error',
  message:
    'index' in selector
      ? `No citation at index ${selector.index} in this document.`
      : `No citation of source "${selector.sourceId}" at occurrence ${selector.occurrence ?? 0}.`,
});

const cloneDoc = (doc: TiptapNode): TiptapNode => JSON.parse(JSON.stringify(doc)) as TiptapNode;

function mergePatch(current: CitationEditOptions, patch: CitationEditPatch): CitationEditOptions {
  return normalizeCitationOptions({
    pages: patch.pages === undefined ? current.pages : (patch.pages ?? ''),
    suppressAuthor: patch.suppressAuthor ?? current.suppressAuthor,
    suppressYear: patch.suppressYear ?? current.suppressYear,
    suppressTitle: patch.suppressTitle ?? current.suppressTitle,
    prefix: patch.prefix === undefined ? current.prefix : (patch.prefix ?? ''),
    suffix: patch.suffix === undefined ? current.suffix : (patch.suffix ?? ''),
  });
}

/**
 * Apply an Edit Citation patch to one citation instance. The input
 * document is never mutated; an invalid patch or unknown selector
 * returns the original document unchanged with named issues.
 */
export function applyCitationEdit(
  doc: TiptapNode,
  selector: CitationSelector,
  patch: CitationEditPatch,
): CitationEditResult {
  const next = cloneDoc(doc);
  const target = select(locateCitations(next), selector);
  if (!target) return { ok: false, doc, citation: null, issues: [notFound(selector)] };
  const options = mergePatch(target.instance.options, patch);
  const issues = validateCitationOptions(options, target.instance.style, target.instance.source);
  if (issues.some((issue) => issue.severity === 'error')) {
    return { ok: false, doc, citation: null, issues };
  }
  const attrs: Record<string, unknown> = { ...(target.node.attrs ?? {}) };
  for (const key of ['pages', 'prefix', 'suffix'] as const) {
    if (options[key]) attrs[key] = options[key];
    else delete attrs[key];
  }
  for (const key of ['suppressAuthor', 'suppressYear', 'suppressTitle'] as const) {
    if (options[key]) attrs[key] = true;
    else delete attrs[key];
  }
  target.node.attrs = attrs;
  const citation = collectCitationInstances(next)[target.instance.index];
  if (!citation) return { ok: false, doc, citation: null, issues: [notFound(selector)] };
  return { ok: true, doc: next, citation, issues };
}

/**
 * Convert one citation to static text: the citation node is replaced
 * by a plain text node carrying the rendered citation (marks kept),
 * so later source/style updates no longer change it. Refuses, leaving
 * the document unchanged, when the citation would render empty.
 */
export function convertCitationToStaticText(
  doc: TiptapNode,
  selector: CitationSelector,
): CitationConvertResult {
  const next = cloneDoc(doc);
  const target = select(locateCitations(next), selector);
  if (!target) return { ok: false, doc, text: null, issues: [notFound(selector)] };
  const issues = validateCitationOptions(
    target.instance.options,
    target.instance.style,
    target.instance.source,
  );
  const rendered = target.instance.text.trim();
  if (!rendered || rendered === '()') {
    issues.push({
      code: 'empty-citation',
      severity: 'error',
      message: 'This citation renders empty; edit it before converting it to static text.',
    });
  }
  if (issues.some((issue) => issue.severity === 'error') || !target.parent?.content) {
    if (!target.parent?.content) {
      issues.push({
        code: 'citation-not-in-content',
        severity: 'error',
        message: 'This citation is not inside document content and cannot be replaced.',
      });
    }
    return { ok: false, doc, text: null, issues };
  }
  const replacement: TiptapNode = { type: 'text', text: rendered };
  if (target.node.marks?.length) replacement.marks = target.node.marks;
  target.parent.content[target.childIndex] = replacement;
  return { ok: true, doc: next, text: rendered, issues };
}
