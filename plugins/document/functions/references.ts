import type { TiptapNode } from '../document-types';
import { type CrossReferenceTarget, collectCrossReferenceTargets, documentNodeText } from './links';
import type { TiptapNode } from '@dockflow/lib/document-types';
import { documentNodeText } from './links';

/**
 * References (Word parity §7): table of contents, footnotes/endnotes,
 * captions, citations & bibliography, index, table of authorities.
 * Pure engine over the Tiptap JSON document; reference objects are
 * editor nodes whose entries are derived, never stored stale.
 * Contract: .agents/notes/requirements/document-references.md.
 */

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const str = (value: unknown, max = 2000): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Walk every node in document order with its ancestor types. */
export function walkNodes(node: TiptapNode, visit: (node: TiptapNode) => void): void {
  visit(node);
  for (const child of node.content ?? []) walkNodes(child, visit);
}

function cloneDoc(doc: TiptapNode): TiptapNode {
  return JSON.parse(JSON.stringify(doc)) as TiptapNode;
}

/* ------------------------------------------------------------------ */
/* Table of contents                                                   */
/* ------------------------------------------------------------------ */

export const TOC_STYLES = ['classic', 'distinct', 'fancy', 'modern', 'simple'] as const;
export type TocStyle = (typeof TOC_STYLES)[number];
export const TOC_LEADERS = ['dots', 'dashes', 'line', 'none'] as const;
export type TocLeader = (typeof TOC_LEADERS)[number];

export interface TocOptions {
  style: TocStyle;
  /** Deepest heading level included, 1–9 (headings cap at 6). */
  levels: number;
  showPageNumbers: boolean;
  rightAlignPageNumbers: boolean;
  leader: TocLeader;
  /** Web mode: hyperlinks instead of page numbers. */
  hyperlinks: boolean;
  /** Outline levels from paragraph outlineLevel attrs, not only headings. */
  useOutlineLevels: boolean;
  title: string;
}

export const DEFAULT_TOC_OPTIONS: TocOptions = {
  style: 'classic',
  levels: 3,
  showPageNumbers: true,
  rightAlignPageNumbers: true,
  leader: 'dots',
  hyperlinks: false,
  useOutlineLevels: true,
  title: 'Contents',
};

export function normalizeTocOptions(value: unknown): TocOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    style: oneOf(v.style, TOC_STYLES, 'classic'),
    levels: Math.round(clamp(v.levels, 1, 9, 3)),
    showPageNumbers: v.showPageNumbers !== false,
    rightAlignPageNumbers: v.rightAlignPageNumbers !== false,
    leader: oneOf(v.leader, TOC_LEADERS, 'dots'),
    hyperlinks: v.hyperlinks === true,
    useOutlineLevels: v.useOutlineLevels !== false,
    title: str(v.title, 200) || 'Contents',
  };
}

export interface TocEntry {
  level: number;
  text: string;
  /** Heading slug for hyperlink mode. */
  slug: string;
  source: 'heading' | 'tc' | 'outline';
}

export function tocEntries(doc: TiptapNode, options: TocOptions): TocEntry[] {
  const entries: TocEntry[] = [];
  walkNodes(doc, (node) => {
    if (node.type === 'heading') {
      const level = Math.round(clamp(node.attrs?.level, 1, 6, 1));
      const text = documentNodeText(node).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'heading' });
      }
    } else if (node.type === 'tocEntryMark') {
      const level = Math.round(clamp(node.attrs?.level, 1, 9, 1));
      const text = str(node.attrs?.text, 500).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'tc' });
      }
    } else if (
      options.useOutlineLevels &&
      node.type === 'paragraph' &&
      typeof node.attrs?.outlineLevel === 'number'
    ) {
      const level = Math.round(clamp(node.attrs.outlineLevel, 1, 9, 1));
      const text = documentNodeText(node).trim();
      if (text && level <= options.levels) {
        entries.push({ level, text, slug: slugify(text), source: 'outline' });
      }
    }
  });
  return entries;
}

export function slugify(text: string): string {
  return (
    foldText(text)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'heading'
  );
}

export const TOC_GALLERY: Array<{ id: string; options: Partial<TocOptions> }> = [
  { id: 'automatic-1', options: { style: 'classic', levels: 3, title: 'Contents' } },
  { id: 'automatic-2', options: { style: 'modern', levels: 2, title: 'Table of Contents' } },
  { id: 'manual', options: { style: 'simple', levels: 3, hyperlinks: true } },
];

/* ------------------------------------------------------------------ */
/* Footnotes & endnotes                                                */
/* ------------------------------------------------------------------ */

export const NOTE_KINDS = ['footnote', 'endnote'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const NOTE_FORMATS = ['decimal', 'roman-lower', 'roman-upper', 'letter', 'symbol'] as const;
export type NoteFormat = (typeof NOTE_FORMATS)[number];

export interface NoteOptions {
  location: 'page-bottom' | 'below-text' | 'end-of-section' | 'end-of-document';
  columns: number;
  format: NoteFormat;
  startAt: number;
  restart: 'continuous' | 'each-page' | 'each-section';
  separator: string;
  continuationSeparator: string;
  continuationNotice: string;
}

export const DEFAULT_NOTE_OPTIONS: NoteOptions = {
  location: 'page-bottom',
  columns: 1,
  format: 'decimal',
  startAt: 1,
  restart: 'continuous',
  separator: '─'.repeat(24),
  continuationSeparator: '─'.repeat(36),
  continuationNotice: '(continued)',
};

export function normalizeNoteOptions(value: unknown): NoteOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    location: oneOf(
      v.location,
      ['page-bottom', 'below-text', 'end-of-section', 'end-of-document'] as const,
      'page-bottom',
    ),
    columns: Math.round(clamp(v.columns, 1, 4, 1)),
    format: oneOf(v.format, NOTE_FORMATS, 'decimal'),
    startAt: Math.round(clamp(v.startAt, 0, 9999, 1)),
    restart: oneOf(v.restart, ['continuous', 'each-page', 'each-section'] as const, 'continuous'),
    separator: str(v.separator, 200) || DEFAULT_NOTE_OPTIONS.separator,
    continuationSeparator:
      str(v.continuationSeparator, 200) || DEFAULT_NOTE_OPTIONS.continuationSeparator,
    continuationNotice: str(v.continuationNotice, 200),
  };
}

const NOTE_SYMBOLS = ['*', '†', '‡', '§', '¶', '#', '‖', '**', '††', '‡‡'];

export function noteMark(index: number, format: NoteFormat, customMark?: string): string {
  if (customMark) return customMark;
  const n = index + 1;
  switch (format) {
    case 'roman-lower':
      return toRoman(n).toLowerCase();
    case 'roman-upper':
      return toRoman(n);
    case 'letter': {
      let out = '';
      let x = n;
      while (x > 0) {
        x -= 1;
        out = String.fromCharCode(97 + (x % 26)) + out;
        x = Math.floor(x / 26);
      }
      return out;
    }
    case 'symbol':
      return NOTE_SYMBOLS[index % NOTE_SYMBOLS.length] ?? '*';
    default:
      return String(n);
  }
}

export function toRoman(n: number): string {
  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let out = '';
  let x = Math.max(1, Math.round(n));
  for (const [value, glyph] of table) {
    while (x >= value) {
      out += glyph;
      x -= value;
    }
  }
  return out;
}

export interface NoteEntry {
  id: string;
  kind: NoteKind;
  text: string;
  customMark: string;
  /** 0-based order among notes of the same kind. */
  index: number;
  mark: string;
}

export function collectNotes(
  doc: TiptapNode,
  options: NoteOptions = DEFAULT_NOTE_OPTIONS,
): NoteEntry[] {
  const notes: NoteEntry[] = [];
  const counters: Record<NoteKind, number> = { footnote: 0, endnote: 0 };
  walkNodes(doc, (node) => {
    if (node.type !== 'footnoteReference') return;
    const kind = oneOf(node.attrs?.kind, NOTE_KINDS, 'footnote');
    const index = counters[kind]++;
    const customMark = str(node.attrs?.customMark, 20);
    notes.push({
      id: str(node.attrs?.id, 100) || `note-${notes.length + 1}`,
      kind,
      text: str(node.attrs?.text, 10000),
      customMark,
      index,
      mark: noteMark(options.startAt - 1 + index, options.format, customMark || undefined),
    });
  });
  return notes;
}

/** Convert notes between footnote/endnote (all, or the given ids). */
export function convertNotes(
  doc: TiptapNode,
  to: NoteKind,
  ids?: string[],
): { doc: TiptapNode; converted: number } {
  const next = cloneDoc(doc);
  let converted = 0;
  walkNodes(next, (node) => {
    if (node.type !== 'footnoteReference') return;
    if (ids && !ids.includes(str(node.attrs?.id, 100))) return;
    node.attrs = { ...(node.attrs ?? {}), kind: to };
    converted += 1;
  });
  return { doc: next, converted };
}

/** Swap every footnote to endnote and vice versa. */
export function swapNotes(doc: TiptapNode): TiptapNode {
  const next = cloneDoc(doc);
  walkNodes(next, (node) => {
    if (node.type !== 'footnoteReference') return;
    const kind = oneOf(node.attrs?.kind, NOTE_KINDS, 'footnote');
    node.attrs = { ...(node.attrs ?? {}), kind: kind === 'footnote' ? 'endnote' : 'footnote' };
  });
  return next;
}

/* ------------------------------------------------------------------ */
/* Captions                                                            */
/* ------------------------------------------------------------------ */

export const CAPTION_LABELS = ['Figure', 'Table', 'Equation'] as const;
export const CAPTION_NUMBER_FORMATS = ['decimal', 'roman-upper', 'roman-lower', 'letter'] as const;
export type CaptionNumberFormat = (typeof CAPTION_NUMBER_FORMATS)[number];

export interface Caption {
  label: string;
  text: string;
  position: 'above' | 'below';
  numberFormat: CaptionNumberFormat;
  includeChapter: boolean;
  chapterSeparator: '-' | '.' | ':' | '–';
  excludeLabel: boolean;
  /** Derived display, e.g. "Figure 2-3: …". */
  display: string;
  number: number;
  chapter: number;
}

export function normalizeCaption(value: unknown): Omit<Caption, 'display' | 'number' | 'chapter'> {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    label: str(v.label, 100) || 'Figure',
    text: str(v.text, 2000),
    position: oneOf(v.position, ['above', 'below'] as const, 'below'),
    numberFormat: oneOf(v.numberFormat, CAPTION_NUMBER_FORMATS, 'decimal'),
    includeChapter: v.includeChapter === true,
    chapterSeparator: oneOf(v.chapterSeparator, ['-', '.', ':', '–'] as const, '-'),
    excludeLabel: v.excludeLabel === true,
  };
}

export function collectCaptions(doc: TiptapNode): Caption[] {
  const captions: Caption[] = [];
  const counters = new Map<string, number>();
  let chapter = 0;
  walkNodes(doc, (node) => {
    if (node.type === 'heading' && Math.round(clamp(node.attrs?.level, 1, 6, 1)) === 1) {
      chapter += 1;
    }
    if (node.type !== 'documentCaption') return;
    const base = normalizeCaption(node.attrs);
    const number = (counters.get(base.label) ?? 0) + 1;
    counters.set(base.label, number);
    const formatted =
      base.numberFormat === 'decimal'
        ? String(number)
        : noteMark(number - 1, base.numberFormat === 'letter' ? 'letter' : base.numberFormat);
    const numberPart =
      base.includeChapter && chapter > 0
        ? `${chapter}${base.chapterSeparator}${formatted}`
        : formatted;
    const display = base.excludeLabel
      ? `${numberPart}${base.text ? `: ${base.text}` : ''}`
      : `${base.label} ${numberPart}${base.text ? `: ${base.text}` : ''}`;
    captions.push({ ...base, display, number, chapter });
  });
  return captions;
}

/** Table of figures entries for one caption label. */
export function tableOfFigures(doc: TiptapNode, label = 'Figure'): TocEntry[] {
  return collectCaptions(doc)
    .filter((caption) => caption.label === label)
    .map((caption) => ({
      level: 1,
      text: caption.display,
      slug: slugify(caption.display),
      source: 'tc' as const,
    }));
}

/**
 * Cross-reference targets for captions (Word §7 "Cross-reference to
 * caption"): every `documentCaption` node, labelled with its derived
 * label+number (custom labels, chapter prefix and exclude-label all
 * honoured via `collectCaptions`), so the Links bar insert-as modes
 * (full / label-number / text-only / above-below) work unchanged.
 * `order` is the preorder node index, matching links.ts targets.
 */
export function captionCrossReferenceTargets(doc: TiptapNode): CrossReferenceTarget[] {
  const captions = collectCaptions(doc);
  const orders: number[] = [];
  let order = 0;
  walkNodes(doc, (node) => {
    if (node.type === 'documentCaption') orders.push(order);
    order += 1;
  });
  return captions.map((caption, index) => ({
    id: `caption-${index + 1}`,
    type: 'caption' as const,
    label:
      caption.text && caption.display.endsWith(`: ${caption.text}`)
        ? caption.display.slice(0, -caption.text.length - 2)
        : caption.display,
    text: caption.text,
    number: caption.number,
    order: orders[index] ?? index,
  }));
}

/** All cross-reference targets (links.ts kinds + captions), in document order. */
export function collectAllCrossReferenceTargets(doc: TiptapNode): CrossReferenceTarget[] {
  return [...collectCrossReferenceTargets(doc), ...captionCrossReferenceTargets(doc)].sort(
    (a, b) => a.order - b.order,
  );
}

/* ------------------------------------------------------------------ */
/* Citations & bibliography                                            */
/* ------------------------------------------------------------------ */

export const CITATION_STYLES = ['apa', 'mla', 'chicago', 'harvard', 'ieee', 'turabian'] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number];
export const SOURCE_TYPES = [
  'book',
  'journal',
  'website',
  'report',
  'conference',
  'film',
  'other',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export interface SourceRecord {
  id: string;
  type: SourceType;
  authors: string[];
  title: string;
  year: string;
  publisher: string;
  city: string;
  journal: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  accessed: string;
  placeholder: boolean;
}

export function normalizeSource(value: unknown): SourceRecord {
  const v = (value ?? {}) as Record<string, unknown>;
  const authors = Array.isArray(v.authors)
    ? v.authors
        .map((a) => str(a, 200))
        .filter(Boolean)
        .slice(0, 50)
    : str(v.authors, 1000)
        .split(/[;\n]/)
        .map((a) => a.trim())
        .filter(Boolean);
  return {
    id: str(v.id, 100) || slugify(`${authors[0] ?? 'source'}-${str(v.year, 20)}`),
    type: oneOf(v.type, SOURCE_TYPES, 'book'),
    authors,
    title: str(v.title, 1000),
    year: str(v.year, 20),
    publisher: str(v.publisher, 500),
    city: str(v.city, 200),
    journal: str(v.journal, 500),
    volume: str(v.volume, 50),
    issue: str(v.issue, 50),
    pages: str(v.pages, 100),
    url: str(v.url, 2000),
    accessed: str(v.accessed, 100),
    placeholder: v.placeholder === true,
  };
}

/** "Smith, John" → { surname: 'Smith', given: 'John' }; "John Smith" likewise. */
export function parseAuthor(author: string): { surname: string; given: string } {
  const trimmed = author.trim();
  if (trimmed.includes(',')) {
    const [surname, ...rest] = trimmed.split(',');
    return { surname: (surname ?? '').trim(), given: rest.join(',').trim() };
  }
  const parts = trimmed.split(/\s+/);
  return { surname: parts[parts.length - 1] ?? trimmed, given: parts.slice(0, -1).join(' ') };
}

const initials = (given: string): string =>
  given
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}.`)
    .join(' ');

function authorList(source: SourceRecord, style: CitationStyle): string {
  const parsed = source.authors.map(parseAuthor);
  if (parsed.length === 0) return '';
  switch (style) {
    case 'apa':
    case 'harvard':
      return parsed
        .map((a, i) =>
          i === parsed.length - 1 && parsed.length > 1
            ? `& ${a.surname}, ${initials(a.given)}`
            : `${a.surname}, ${initials(a.given)}`,
        )
        .join(', ');
    case 'mla':
    case 'chicago':
    case 'turabian': {
      const first = parsed[0] as { surname: string; given: string };
      if (parsed.length === 1) return `${first.surname}, ${first.given}`;
      if (parsed.length === 2) {
        const second = parsed[1] as { surname: string; given: string };
        return `${first.surname}, ${first.given}, and ${second.given} ${second.surname}`;
      }
      return `${first.surname}, ${first.given}, et al.`;
    }
    case 'ieee':
      return parsed.map((a) => `${initials(a.given)} ${a.surname}`).join(', ');
  }
}

export function formatBibliographyEntry(source: SourceRecord, style: CitationStyle): string {
  const authors = authorList(source, style);
  const year = source.year || 'n.d.';
  const title = source.title || '(untitled)';
  const tail = [source.journal, source.publisher, source.city, source.url]
    .filter(Boolean)
    .join(', ');
  switch (style) {
    case 'apa':
    case 'harvard':
      return [authors && `${authors} (${year}).`, `${title}.`, tail && `${tail}.`]
        .filter(Boolean)
        .join(' ');
    case 'mla':
      return [authors && `${authors}.`, `"${title}."`, tail && `${tail},`, `${year}.`]
        .filter(Boolean)
        .join(' ');
    case 'chicago':
    case 'turabian':
      return [authors && `${authors}.`, `${title}.`, tail && `${tail},`, `${year}.`]
        .filter(Boolean)
        .join(' ');
    case 'ieee':
      return [
        authors && `${authors},`,
        `"${title},"`,
        source.journal && `${source.journal},`,
        source.volume && `vol. ${source.volume},`,
        source.pages && `pp. ${source.pages},`,
        `${year}.`,
      ]
        .filter(Boolean)
        .join(' ');
  }
}

export interface CitationOptions {
  pages?: string;
  suppressAuthor?: boolean;
  suppressYear?: boolean;
  suppressTitle?: boolean;
  prefix?: string;
  suffix?: string;
}

export function formatCitation(
  source: SourceRecord,
  style: CitationStyle,
  options: CitationOptions = {},
  number = 1,
): string {
  const surnames = source.authors.map((a) => parseAuthor(a).surname);
  const authorPart = options.suppressAuthor
    ? ''
    : surnames.length === 0
      ? ''
      : surnames.length === 1
        ? surnames[0]
        : surnames.length === 2
          ? `${surnames[0]} & ${surnames[1]}`
          : `${surnames[0]} et al.`;
  const yearPart = options.suppressYear ? '' : source.year || 'n.d.';
  const parenthesised = (parts: Array<string | undefined>, separator: string): string => {
    const kept = parts.filter(Boolean);
    return kept.length > 0 ? `(${kept.join(separator)})` : '';
  };
  let core: string;
  switch (style) {
    case 'ieee':
      core = `[${number}]`;
      break;
    case 'mla':
      core = parenthesised([authorPart, options.pages], ' ');
      break;
    case 'chicago':
    case 'turabian':
      core = parenthesised([authorPart, yearPart, options.pages], ' ');
      break;
    default:
      core = parenthesised(
        [authorPart, yearPart, options.pages ? `p. ${options.pages}` : ''],
        ', ',
      );
  }
  if (!options.suppressTitle && surnames.length === 0 && style !== 'ieee' && source.title) {
    core = `("${source.title}"${yearPart ? `, ${yearPart}` : ''})`;
  }
  return [options.prefix, core, options.suffix].filter(Boolean).join(' ');
}

/** Sources cited in the document, deduplicated by id, first-citation order. */
export function collectSources(doc: TiptapNode): SourceRecord[] {
  const seen = new Map<string, SourceRecord>();
  walkNodes(doc, (node) => {
    if (node.type !== 'citation') return;
    const source = normalizeSource(node.attrs?.source);
    if (!seen.has(source.id)) seen.set(source.id, source);
  });
  return [...seen.values()];
}

export function bibliographyEntries(
  doc: TiptapNode,
  style: CitationStyle,
): Array<{ source: SourceRecord; text: string }> {
  const sources = collectSources(doc);
  const sorted =
    style === 'ieee'
      ? sources
      : [...sources].sort((a, b) =>
          foldText(parseAuthor(a.authors[0] ?? a.title).surname).localeCompare(
            foldText(parseAuthor(b.authors[0] ?? b.title).surname),
          ),
        );
  return sorted.map((source) => ({ source, text: formatBibliographyEntry(source, style) }));
}

/* ------------------------------------------------------------------ */
/* Index                                                               */
/* ------------------------------------------------------------------ */

export interface IndexMark {
  main: string;
  sub: string;
  crossReference: string;
  pageRange: boolean;
}

export interface IndexEntry {
  main: string;
  subentries: Array<{ sub: string; count: number }>;
  count: number;
  crossReference: string;
}

export function normalizeIndexMark(value: unknown): IndexMark {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    main: str(v.main, 500),
    sub: str(v.sub, 500),
    crossReference: str(v.crossReference, 500),
    pageRange: v.pageRange === true,
  };
}

export function collectIndexMarks(doc: TiptapNode): IndexMark[] {
  const marks: IndexMark[] = [];
  walkNodes(doc, (node) => {
    if (node.type === 'indexMark') marks.push(normalizeIndexMark(node.attrs));
  });
  return marks.filter((mark) => mark.main);
}

export function buildIndex(marks: IndexMark[]): IndexEntry[] {
  const byMain = new Map<string, IndexEntry>();
  for (const mark of marks) {
    let entry = byMain.get(foldText(mark.main));
    if (!entry) {
      entry = { main: mark.main, subentries: [], count: 0, crossReference: '' };
      byMain.set(foldText(mark.main), entry);
    }
    entry.count += 1;
    if (mark.crossReference) entry.crossReference = mark.crossReference;
    if (mark.sub) {
      const existing = entry.subentries.find((s) => foldText(s.sub) === foldText(mark.sub));
      if (existing) existing.count += 1;
      else entry.subentries.push({ sub: mark.sub, count: 1 });
    }
  }
  const entries = [...byMain.values()].sort((a, b) =>
    foldText(a.main).localeCompare(foldText(b.main)),
  );
  for (const entry of entries) {
    entry.subentries.sort((a, b) => foldText(a.sub).localeCompare(foldText(b.sub)));
  }
  return entries;
}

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

/* ------------------------------------------------------------------ */
/* Table of authorities                                                */
/* ------------------------------------------------------------------ */

export const AUTHORITY_CATEGORIES = [
  'Cases',
  'Constitutional Provisions',
  'Statutes',
  'Rules',
  'Treatises',
  'Other Authorities',
] as const;

export interface AuthorityMark {
  category: string;
  longCitation: string;
  shortCitation: string;
}

export function collectAuthorityMarks(doc: TiptapNode): AuthorityMark[] {
  const marks: AuthorityMark[] = [];
  walkNodes(doc, (node) => {
    if (node.type !== 'authorityMark') return;
    const v = (node.attrs ?? {}) as Record<string, unknown>;
    const longCitation = str(v.longCitation, 1000);
    if (!longCitation) return;
    marks.push({
      category: str(v.category, 200) || 'Cases',
      longCitation,
      shortCitation: str(v.shortCitation, 500),
    });
  });
  return marks;
}

export function buildAuthorities(
  marks: AuthorityMark[],
  categories: string[] = [...AUTHORITY_CATEGORIES],
): Array<{
  category: string;
  entries: Array<{ citation: string; count: number; passim: boolean }>;
}> {
  return categories
    .map((category) => {
      const counts = new Map<string, number>();
      for (const mark of marks.filter((m) => m.category === category)) {
        counts.set(mark.longCitation, (counts.get(mark.longCitation) ?? 0) + 1);
      }
      const entries = [...counts.entries()]
        .map(([citation, count]) => ({ citation, count, passim: count >= 5 }))
        .sort((a, b) => foldText(a.citation).localeCompare(foldText(b.citation)));
      return { category, entries };
    })
    .filter((group) => group.entries.length > 0);
}

/* ------------------------------------------------------------------ */
/* Whole-document analysis (server + panel share this)                 */
/* ------------------------------------------------------------------ */

export interface ReferencesAnalysis {
  toc: TocEntry[];
  notes: NoteEntry[];
  captions: Caption[];
  sources: SourceRecord[];
  index: IndexEntry[];
  authorities: ReturnType<typeof buildAuthorities>;
}

export function analyseReferences(
  doc: TiptapNode,
  tocOptions: TocOptions = DEFAULT_TOC_OPTIONS,
  noteOptions: NoteOptions = DEFAULT_NOTE_OPTIONS,
): ReferencesAnalysis {
  return {
    toc: tocEntries(doc, tocOptions),
    notes: collectNotes(doc, noteOptions),
    captions: collectCaptions(doc),
    sources: collectSources(doc),
    index: buildIndex(collectIndexMarks(doc)),
    authorities: buildAuthorities(collectAuthorityMarks(doc)),
  };
}
