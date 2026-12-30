import type { buildAuthorities } from './build-authorities';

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

export interface TocEntry {
  level: number;
  text: string;
  /** Heading slug for hyperlink mode. */
  slug: string;
  source: 'heading' | 'tc' | 'outline';
}

export const TOC_GALLERY: Array<{ id: string; options: Partial<TocOptions> }> = [
  { id: 'automatic-1', options: { style: 'classic', levels: 3, title: 'Contents' } },
  { id: 'automatic-2', options: { style: 'modern', levels: 2, title: 'Table of Contents' } },
  { id: 'manual', options: { style: 'simple', levels: 3, hyperlinks: true } },
];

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

export const NOTE_SYMBOLS = ['*', '†', '‡', '§', '¶', '#', '‖', '**', '††', '‡‡'];

export interface NoteEntry {
  id: string;
  kind: NoteKind;
  text: string;
  customMark: string;
  /** 0-based order among notes of the same kind. */
  index: number;
  mark: string;
}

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

export interface CitationOptions {
  pages?: string;
  suppressAuthor?: boolean;
  suppressYear?: boolean;
  suppressTitle?: boolean;
  prefix?: string;
  suffix?: string;
}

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

export interface ReferencesAnalysis {
  toc: TocEntry[];
  notes: NoteEntry[];
  captions: Caption[];
  sources: SourceRecord[];
  index: IndexEntry[];
  authorities: ReturnType<typeof buildAuthorities>;
}
