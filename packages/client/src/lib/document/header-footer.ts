import type { HeaderFooterZones, PageNumberFormat, PageNumberSettings } from '@/lib/document-types';

export const EMPTY_ZONES: HeaderFooterZones = { left: '', center: '', right: '' };

export const DEFAULT_PAGE_NUMBER: PageNumberSettings = {
  enabled: true,
  position: 'bottom',
  alignment: 'center',
  format: 'decimal',
  startAt: null,
  chapter: false,
  chapterSeparator: '-',
};

export const ZONE_MAX = 500;

export const POSITIONS = ['top', 'bottom', 'margin-left', 'margin-right'] as const;

export const ALIGNMENTS = ['left', 'center', 'right'] as const;

export const FORMATS = [
  'decimal',
  'roman-lower',
  'roman-upper',
  'letter-lower',
  'letter-upper',
] as const;

export const SEPARATORS = ['-', '.', ':', '–'] as const;

export interface HeaderFooterGalleryEntry {
  id: string;
  label: string;
  zones: HeaderFooterZones;
}

export const HEADER_GALLERY: HeaderFooterGalleryEntry[] = [
  { id: 'blank', label: 'Blank', zones: { ...EMPTY_ZONES } },
  { id: 'title-center', label: 'Title centred', zones: { ...EMPTY_ZONES, center: '{title}' } },
  {
    id: 'title-date',
    label: 'Title and date',
    zones: { left: '{title}', center: '', right: '{date}' },
  },
  {
    id: 'author-title',
    label: 'Author and title',
    zones: { left: '{author}', center: '{title}', right: '' },
  },
  {
    id: 'chapter-page',
    label: 'Chapter and page',
    zones: { left: '{chapter}', center: '', right: '{page}' },
  },
  {
    id: 'title-page',
    label: 'Title and page',
    zones: { left: '{title}', center: '', right: '{page}' },
  },
];

export const FOOTER_GALLERY: HeaderFooterGalleryEntry[] = [
  { id: 'blank', label: 'Blank', zones: { ...EMPTY_ZONES } },
  { id: 'page-center', label: 'Page centred', zones: { ...EMPTY_ZONES, center: '{page}' } },
  {
    id: 'page-of-pages',
    label: 'Page X of Y',
    zones: { ...EMPTY_ZONES, center: '{page} / {pages}' },
  },
  {
    id: 'title-page',
    label: 'Title and page',
    zones: { left: '{title}', center: '', right: '{page}' },
  },
  {
    id: 'date-page',
    label: 'Date and page',
    zones: { left: '{date}', center: '', right: '{page}' },
  },
  {
    id: 'author-page',
    label: 'Author and page',
    zones: { left: '{author}', center: '', right: '{page}' },
  },
];

export interface PageNumberGalleryEntry {
  id: string;
  label: string;
  pageNumber: Partial<PageNumberSettings>;
}

export const PAGE_NUMBER_GALLERY: PageNumberGalleryEntry[] = [
  {
    id: 'bottom-center',
    label: 'Bottom centre',
    pageNumber: { position: 'bottom', alignment: 'center', format: 'decimal' },
  },
  {
    id: 'bottom-right',
    label: 'Bottom right',
    pageNumber: { position: 'bottom', alignment: 'right', format: 'decimal' },
  },
  {
    id: 'top-right',
    label: 'Top right',
    pageNumber: { position: 'top', alignment: 'right', format: 'decimal' },
  },
  {
    id: 'top-center-roman',
    label: 'Top centre, roman',
    pageNumber: { position: 'top', alignment: 'center', format: 'roman-lower' },
  },
  {
    id: 'margin-left',
    label: 'Left margin',
    pageNumber: { position: 'margin-left', alignment: 'center', format: 'decimal' },
  },
  {
    id: 'margin-right',
    label: 'Right margin',
    pageNumber: { position: 'margin-right', alignment: 'center', format: 'decimal' },
  },
];

export const ROMAN: Array<[number, string]> = [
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

export interface HeaderFooterContext {
  /** Physical page (1-based) — variant selection uses this. */
  page: number;
  totalPages?: number | undefined;
  title?: string | undefined;
  author?: string | undefined;
  chapterTitle?: string | undefined;
  chapterNumber?: number | undefined;
  date?: Date | undefined;
  locale?: string | undefined;
}

export interface ResolvedHeaderFooter {
  variant: 'primary' | 'first' | 'even';
  header: HeaderFooterZones;
  footer: HeaderFooterZones;
  /** Formatted number for margin positions; '' otherwise. */
  marginPageNumber: string;
  marginSide: 'left' | 'right' | null;
}

export const TYPST_PATTERNS: Record<PageNumberFormat, string> = {
  decimal: '1',
  'roman-lower': 'i',
  'roman-upper': 'I',
  'letter-lower': 'a',
  'letter-upper': 'A',
};
