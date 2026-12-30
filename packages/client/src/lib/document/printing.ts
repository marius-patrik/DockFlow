import type { PageSetup } from '../document-types';

export type PaperName = PageSetup['paper'];

export const PAPER_NAMES: PaperName[] = ['a4', 'us-letter', 'a5', 'a3'];

export const PAPER_SOURCES = ['auto', 'tray-1', 'tray-2', 'manual-feed', 'envelope'] as const;

export type PaperSource = (typeof PAPER_SOURCES)[number];

export interface PrinterProperties {
  id: string;
  name: string;
  kind: 'system' | 'pdf' | 'xps';
  duplex: boolean;
  colour: boolean;
  papers: PaperName[];
  sources: PaperSource[];
  maxCopies: number;
  resolutionDpi: number;
  status: 'ready' | 'virtual';
}

/**
 * Printer catalogue. The web client cannot enumerate OS printers;
 * the system printer is reached through the browser print dialog,
 * PDF/XPS are virtual printers rendered server-side (§22 binary).
 */
export const PRINTERS: PrinterProperties[] = [
  {
    id: 'system-default',
    name: 'System default printer',
    kind: 'system',
    duplex: true,
    colour: true,
    papers: [...PAPER_NAMES],
    sources: [...PAPER_SOURCES],
    maxCopies: 999,
    resolutionDpi: 600,
    status: 'ready',
  },
  {
    id: 'print-to-pdf',
    name: 'Print to PDF',
    kind: 'pdf',
    duplex: true,
    colour: true,
    papers: [...PAPER_NAMES],
    sources: ['auto'],
    maxCopies: 1,
    resolutionDpi: 1200,
    status: 'virtual',
  },
  {
    id: 'print-to-xps',
    name: 'Print to XPS',
    kind: 'xps',
    duplex: true,
    colour: true,
    papers: [...PAPER_NAMES],
    sources: ['auto'],
    maxCopies: 1,
    resolutionDpi: 1200,
    status: 'virtual',
  },
];

export type PrintRangeMode = 'all' | 'current' | 'custom';

export type PrintWhat =
  'document' | 'properties' | 'tracked-changes' | 'styles' | 'autotext' | 'key-assignments';

export const PRINT_WHAT: PrintWhat[] = [
  'document',
  'properties',
  'tracked-changes',
  'styles',
  'autotext',
  'key-assignments',
];

export type DuplexMode = 'one-sided' | 'flip-long-edge' | 'flip-short-edge';

export const PAGES_PER_SHEET = [1, 2, 4, 6, 8, 16] as const;

export type PagesPerSheet = (typeof PAGES_PER_SHEET)[number];

export interface PrintSettings {
  printerId: string;
  copies: number;
  collate: boolean;
  rangeMode: PrintRangeMode;
  customRange: string;
  /** Word's "Print: Odd/Even pages" filter over the selected range. */
  pageFilter: 'all' | 'odd' | 'even';
  printWhat: PrintWhat;
  duplex: DuplexMode;
  orientationOverride: 'document' | 'portrait' | 'landscape';
  paperOverride: 'document' | PaperName;
  pagesPerSheet: PagesPerSheet;
  /** Scale document paper onto this paper; 'none' keeps 100%. */
  scaleToPaper: 'none' | PaperName;
  printMarkup: boolean;
  printHiddenText: boolean;
  printBackground: boolean;
  updateFields: boolean;
  updateLinkedData: boolean;
  sourceFirstPage: PaperSource;
  sourceRest: PaperSource;
  booklet: boolean;
  /** 0 = all sheets in one booklet. */
  sheetsPerBooklet: number;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  printerId: 'system-default',
  copies: 1,
  collate: true,
  rangeMode: 'all',
  customRange: '',
  pageFilter: 'all',
  printWhat: 'document',
  duplex: 'one-sided',
  orientationOverride: 'document',
  paperOverride: 'document',
  pagesPerSheet: 1,
  scaleToPaper: 'none',
  printMarkup: false,
  printHiddenText: false,
  printBackground: false,
  updateFields: true,
  updateLinkedData: false,
  sourceFirstPage: 'auto',
  sourceRest: 'auto',
  booklet: false,
  sheetsPerBooklet: 0,
};

export interface SectionPages {
  /** 1-based absolute page the section starts on. */
  startPage: number;
  pageCount: number;
}

export interface PageRangeResult {
  /** Absolute 1-based pages, order preserved, duplicates removed. */
  pages: number[];
  errors: string[];
  warnings: string[];
}

export interface PagePlacement {
  /** Absolute document page; 0 = blank padding page. */
  page: number;
  /** Fractions of the sheet, origin top-left. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 180;
}

export interface PrintSide {
  placements: PagePlacement[];
  /** Paper source for this side's sheet. */
  source: PaperSource;
}

export interface PrintSheet {
  copy: number;
  front: PrintSide;
  back: PrintSide | null;
}

export interface PrintDocInfo {
  pageCount: number;
  currentPage?: number;
  sections?: SectionPages[];
  pageSetup?: PageSetup;
}

export interface PrintJobPlan {
  settings: PrintSettings;
  printer: PrinterProperties;
  selectedPages: number[];
  rangeErrors: string[];
  warnings: string[];
  sheets: PrintSheet[];
  summary: {
    pages: number;
    sides: number;
    sheets: number;
    copies: number;
    scalePercent: number;
    paper: PaperName;
    orientation: 'portrait' | 'landscape';
  };
}

export const GRID: Record<PagesPerSheet, { cols: number; rows: number }> = {
  1: { cols: 1, rows: 1 },
  2: { cols: 2, rows: 1 },
  4: { cols: 2, rows: 2 },
  6: { cols: 3, rows: 2 },
  8: { cols: 4, rows: 2 },
  16: { cols: 4, rows: 4 },
};

export interface PrintWhatData {
  properties?: Record<string, string | number | undefined>;
  revisions?: unknown[];
  comments?: unknown[];
  styles?: Array<{ name: string; kind?: string; basedOn?: string }>;
  autoText?: Array<{ name: string; text: string }>;
  keyAssignments?: Array<{ keys: string; command: string }>;
}

export interface PrintWhatContent {
  what: PrintWhat;
  title: string;
  lines: string[];
}

export const PRINT_WHAT_TITLES: Record<PrintWhat, string> = {
  document: 'Document',
  properties: 'Document properties',
  'tracked-changes': 'List of tracked changes',
  styles: 'Styles',
  autotext: 'AutoText entries',
  'key-assignments': 'Key assignments',
};

export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

export interface PrintPreparation {
  doc: unknown;
  fieldsUpdated: number;
  linkedDataUpdated: number;
  hiddenRunsRemoved: number;
  includeMarkup: boolean;
  includeBackground: boolean;
}

export interface PreviewPage {
  sheet: number;
  side: 'front' | 'back';
  placements: PagePlacement[];
  /** Rendered sheet size in px at the requested zoom. */
  widthPx: number;
  heightPx: number;
  /** Margins ruler ticks (cm labels) across the sheet width. */
  rulerTicksCm: number[];
}
