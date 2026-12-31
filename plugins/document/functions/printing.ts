/**
 * Printing engine (Word parity §18): printer catalogue + capability
 * properties, print settings, page-range parsing (incl. section
 * ranges p1s2), job planning (copies/collate, duplex sides,
 * pages-per-sheet and booklet imposition, scale-to-paper),
 * print-what listings, print preparation (field update, hidden
 * text), render manifest shared with PDF export, preview model.
 * Pure and server-usable; contract .agents/requirements/document-printing.md.
 */
import type { PageSetup } from '@dockflow/lib/document-types';
import { type FieldContext, updateAllFields } from './fields';
import { CONTRACT_PAPER_CM } from './layout';
import { normalizeComment } from './normalize-comment';
import { normalizeRevision } from './normalize-revision';
import { resolveLayout } from './resolve-layout';

/* ---------------- Printers ---------------- */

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

export function printerById(id: unknown): PrinterProperties {
  return PRINTERS.find((printer) => printer.id === id) ?? PRINTERS[0]!;
}

/* ---------------- Settings ---------------- */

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

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Clamp settings against the selected printer's capabilities. */
export function normalizePrintSettings(raw: unknown): PrintSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<PrintSettings>;
  const printer = printerById(r.printerId);
  const source = (value: unknown): PaperSource => {
    const chosen = pick(value, PAPER_SOURCES, 'auto');
    return printer.sources.includes(chosen) ? chosen : 'auto';
  };
  const paperOverride =
    r.paperOverride === 'document' || PAPER_NAMES.includes(r.paperOverride as PaperName)
      ? (r.paperOverride as PrintSettings['paperOverride'])
      : 'document';
  return {
    printerId: printer.id,
    copies: clampInt(r.copies, 1, 1, printer.maxCopies),
    collate: r.collate !== false,
    rangeMode: pick(r.rangeMode, ['all', 'current', 'custom'], 'all'),
    customRange: typeof r.customRange === 'string' ? r.customRange.slice(0, 500) : '',
    pageFilter: pick(r.pageFilter, ['all', 'odd', 'even'], 'all'),
    printWhat: pick(r.printWhat, PRINT_WHAT, 'document'),
    duplex: printer.duplex
      ? pick(r.duplex, ['one-sided', 'flip-long-edge', 'flip-short-edge'], 'one-sided')
      : 'one-sided',
    orientationOverride: pick(
      r.orientationOverride,
      ['document', 'portrait', 'landscape'],
      'document',
    ),
    paperOverride:
      paperOverride !== 'document' && !printer.papers.includes(paperOverride)
        ? 'document'
        : paperOverride,
    pagesPerSheet: (PAGES_PER_SHEET as readonly number[]).includes(r.pagesPerSheet as number)
      ? (r.pagesPerSheet as PagesPerSheet)
      : 1,
    scaleToPaper:
      r.scaleToPaper === 'none' || PAPER_NAMES.includes(r.scaleToPaper as PaperName)
        ? (r.scaleToPaper as PrintSettings['scaleToPaper'])
        : 'none',
    printMarkup: r.printMarkup === true,
    printHiddenText: r.printHiddenText === true,
    printBackground: r.printBackground === true,
    updateFields: r.updateFields !== false,
    updateLinkedData: r.updateLinkedData === true,
    sourceFirstPage: source(r.sourceFirstPage),
    sourceRest: source(r.sourceRest),
    booklet: r.booklet === true,
    sheetsPerBooklet: clampInt(r.sheetsPerBooklet, 0, 0, 999),
  };
}

/* ---------------- Page ranges ---------------- */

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

/**
 * Word page-range syntax: `1,3,5-12`, open `5-` / `-3`, section
 * pages `p1s2`, section ranges `p1s2-p3s2` and `p2s1-4s1` style
 * shorthand is not Word syntax so it errors, whole section `s2`.
 */
export function parsePageRange(
  spec: string,
  pageCount: number,
  sections: SectionPages[] = [],
): PageRangeResult {
  const pages: number[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const total = Math.max(0, Math.floor(pageCount));
  const push = (page: number, token: string) => {
    if (page < 1 || page > total) {
      warnings.push(`Page ${page} (${token}) is outside 1–${total} and was skipped.`);
      return;
    }
    if (!pages.includes(page)) pages.push(page);
  };
  const pushSpan = (from: number, to: number, token: string) => {
    if (from > to) {
      errors.push(`Range "${token}" runs backwards.`);
      return;
    }
    for (let page = from; page <= to; page += 1) push(page, token);
  };
  const sectionPage = (pageInSection: number, sectionNo: number, token: string): number | null => {
    const section = sections[sectionNo - 1];
    if (!section) {
      errors.push(`Section ${sectionNo} (${token}) does not exist.`);
      return null;
    }
    if (pageInSection < 1 || pageInSection > section.pageCount) {
      warnings.push(
        `Page ${pageInSection} of section ${sectionNo} (${token}) is outside the section and was skipped.`,
      );
      return null;
    }
    return section.startPage + pageInSection - 1;
  };

  for (const rawToken of spec.split(',')) {
    const token = rawToken.trim().toLowerCase().replace(/\s+/g, '');
    if (!token) continue;
    let match = token.match(/^s(\d+)$/);
    if (match) {
      const section = sections[Number(match[1]) - 1];
      if (!section) errors.push(`Section ${match[1]} (${token}) does not exist.`);
      else pushSpan(section.startPage, section.startPage + section.pageCount - 1, token);
      continue;
    }
    match = token.match(/^p(\d+)s(\d+)-p(\d+)s(\d+)$/);
    if (match) {
      const from = sectionPage(Number(match[1]), Number(match[2]), token);
      const to = sectionPage(Number(match[3]), Number(match[4]), token);
      if (from !== null && to !== null) pushSpan(from, to, token);
      continue;
    }
    match = token.match(/^p(\d+)s(\d+)$/);
    if (match) {
      const page = sectionPage(Number(match[1]), Number(match[2]), token);
      if (page !== null) push(page, token);
      continue;
    }
    match = token.match(/^(\d*)-(\d*)$/);
    if (match && (match[1] || match[2])) {
      pushSpan(match[1] ? Number(match[1]) : 1, match[2] ? Number(match[2]) : total, token);
      continue;
    }
    match = token.match(/^(\d+)$/);
    if (match) {
      push(Number(match[1]), token);
      continue;
    }
    errors.push(
      `"${rawToken.trim()}" is not a page, range or section page (try 1,3,5-12 or p1s2).`,
    );
  }
  if (!spec.trim()) errors.push('Enter a page range, for example 1,3,5-12 or p1s2.');
  return { pages, errors, warnings };
}

/* ---------------- Imposition / job plan ---------------- */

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

/** Fit percentage scaling one paper onto another (same orientation). */
export function scaleToPaperPercent(from: PaperName, to: PaperName): number {
  if (from === to) return 100;
  const a = CONTRACT_PAPER_CM[from];
  const b = CONTRACT_PAPER_CM[to];
  return Math.round(Math.min(b.widthCm / a.widthCm, b.heightCm / a.heightCm) * 100);
}

function gridPlacements(pages: number[], perSheet: PagesPerSheet): PagePlacement[] {
  const { cols, rows } = GRID[perSheet];
  return pages.map((page, index) => ({
    page,
    x: (index % cols) / cols,
    y: Math.floor(index / cols) / rows,
    width: 1 / cols,
    height: 1 / rows,
    rotation: 0 as const,
  }));
}

/**
 * Booklet (saddle-stitch) side order for one signature: sides are
 * [last, first], [second, second-last], … padded with blanks (0)
 * to a multiple of 4. Returns sides of two page numbers each.
 */
export function bookletSides(pages: number[]): Array<[number, number]> {
  const padded = [...pages];
  while (padded.length % 4 !== 0) padded.push(0);
  const sides: Array<[number, number]> = [];
  let low = 0;
  let high = padded.length - 1;
  while (low < high) {
    sides.push([padded[high] ?? 0, padded[low] ?? 0]);
    sides.push([padded[low + 1] ?? 0, padded[high - 1] ?? 0]);
    low += 2;
    high -= 2;
  }
  return sides;
}

export function planPrintJob(rawSettings: unknown, info: PrintDocInfo): PrintJobPlan {
  const settings = normalizePrintSettings(rawSettings);
  const printer = printerById(settings.printerId);
  const pageCount = Math.max(1, Math.floor(info.pageCount) || 1);
  const sections = info.sections ?? [{ startPage: 1, pageCount }];
  const warnings: string[] = [];
  let rangeErrors: string[] = [];
  let selected: number[];
  if (settings.rangeMode === 'current') {
    selected = [Math.min(pageCount, Math.max(1, info.currentPage ?? 1))];
  } else if (settings.rangeMode === 'custom') {
    const parsed = parsePageRange(settings.customRange, pageCount, sections);
    selected = parsed.pages;
    rangeErrors = parsed.errors;
    warnings.push(...parsed.warnings);
  } else {
    selected = Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  if (settings.pageFilter !== 'all') {
    selected = selected.filter((page) =>
      settings.pageFilter === 'odd' ? page % 2 === 1 : page % 2 === 0,
    );
  }

  const setup = info.pageSetup;
  const documentPaper: PaperName = setup?.paper ?? 'a4';
  const paper = settings.paperOverride === 'document' ? documentPaper : settings.paperOverride;
  const orientation =
    settings.orientationOverride === 'document'
      ? (setup?.orientation ?? 'portrait')
      : settings.orientationOverride;
  const scalePercent =
    settings.scaleToPaper === 'none'
      ? 100
      : scaleToPaperPercent(documentPaper, settings.scaleToPaper);
  if (settings.booklet && settings.duplex === 'one-sided') {
    warnings.push(
      'Booklet printing needs duplex; sheets are planned front/back for manual flipping.',
    );
  }
  if (settings.booklet && settings.pagesPerSheet !== 1) {
    warnings.push('Booklet imposition overrides pages-per-sheet (2 pages per side).');
  }
  if (!selected.length && !rangeErrors.length) {
    warnings.push('No pages selected to print.');
  }

  // Build the side sequence for one copy.
  const sides: PagePlacement[][] = [];
  if (settings.booklet) {
    const perBooklet =
      settings.sheetsPerBooklet > 0 ? settings.sheetsPerBooklet * 4 : selected.length;
    for (let start = 0; start < selected.length; start += Math.max(4, perBooklet)) {
      for (const pair of bookletSides(selected.slice(start, start + Math.max(4, perBooklet)))) {
        sides.push(gridPlacements(pair, 2));
      }
    }
  } else {
    for (let start = 0; start < selected.length; start += settings.pagesPerSheet) {
      sides.push(
        gridPlacements(
          selected.slice(start, start + settings.pagesPerSheet),
          settings.pagesPerSheet,
        ),
      );
    }
  }

  // Pair sides into sheets (duplex or booklet), then order copies.
  const duplex = settings.duplex !== 'one-sided' || settings.booklet;
  const sheetsPerCopy: Array<{ front: PagePlacement[]; back: PagePlacement[] | null }> = [];
  for (let i = 0; i < sides.length; i += duplex ? 2 : 1) {
    sheetsPerCopy.push({ front: sides[i] ?? [], back: duplex ? (sides[i + 1] ?? []) : null });
  }
  const ordered: PrintSheet[] = [];
  const emit = (copy: number, sheetIndex: number) => {
    const sheet = sheetsPerCopy[sheetIndex]!;
    const source = sheetIndex === 0 ? settings.sourceFirstPage : settings.sourceRest;
    ordered.push({
      copy,
      front: { placements: sheet.front, source },
      back: sheet.back ? { placements: sheet.back, source } : null,
    });
  };
  if (settings.collate) {
    for (let copy = 1; copy <= settings.copies; copy += 1) {
      sheetsPerCopy.forEach((_, index) => {
        emit(copy, index);
      });
    }
  } else {
    sheetsPerCopy.forEach((_, index) => {
      for (let copy = 1; copy <= settings.copies; copy += 1) emit(copy, index);
    });
  }

  return {
    settings,
    printer,
    selectedPages: selected,
    rangeErrors,
    warnings,
    sheets: ordered,
    summary: {
      pages: selected.length,
      sides: ordered.reduce((sum, sheet) => sum + (sheet.back ? 2 : 1), 0),
      sheets: ordered.length,
      copies: settings.copies,
      scalePercent,
      paper,
      orientation,
    },
  };
}

/* ---------------- Print what ---------------- */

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

/** Printable listing for Word's "Print what" choices. */
export function printWhatContent(what: PrintWhat, data: PrintWhatData = {}): PrintWhatContent {
  const lines: string[] = [];
  if (what === 'properties') {
    for (const [key, value] of Object.entries(data.properties ?? {})) {
      if (value !== undefined && value !== '') lines.push(`${key}: ${value}`);
    }
    if (!lines.length) lines.push('(no document properties set)');
  } else if (what === 'tracked-changes') {
    for (const raw of data.revisions ?? []) {
      const rev = normalizeRevision(raw);
      const when = new Date(rev.createdAt).toISOString().slice(0, 10);
      lines.push(
        `${rev.kind} · ${rev.author} · ${when} · "${rev.text}"${rev.detail ? ` (${rev.detail})` : ''}`,
      );
    }
    for (const raw of data.comments ?? []) {
      const comment = normalizeComment(raw);
      lines.push(
        `comment · ${comment.author} · ${comment.resolved ? 'resolved' : 'open'} · "${comment.quote}" — ${comment.body}`,
      );
    }
    if (!lines.length) lines.push('(no tracked changes or comments)');
  } else if (what === 'styles') {
    for (const style of [...(data.styles ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(
        `${style.name}${style.kind ? ` (${style.kind})` : ''}${style.basedOn ? ` — based on ${style.basedOn}` : ''}`,
      );
    }
    if (!lines.length) lines.push('(no styles in use)');
  } else if (what === 'autotext') {
    for (const entry of [...(data.autoText ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
      lines.push(`${entry.name}: ${entry.text}`);
    }
    if (!lines.length) lines.push('(no AutoText entries)');
  } else if (what === 'key-assignments') {
    for (const entry of [...(data.keyAssignments ?? [])].sort((a, b) =>
      a.keys.localeCompare(b.keys),
    )) {
      lines.push(`${entry.keys} — ${entry.command}`);
    }
    if (!lines.length) lines.push('(no key assignments)');
  }
  return { what, title: PRINT_WHAT_TITLES[what], lines };
}

export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

/** Styles actually used in the document (headings + style attrs). */
export function extractPrintStyles(doc: unknown): Array<{ name: string; kind: string }> {
  const found = new Map<string, string>();
  const walk = (node: DocNode) => {
    if (node.type === 'heading') {
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
      found.set(`Heading ${level}`, 'paragraph');
    }
    const style = node.attrs?.styleName ?? node.attrs?.paragraphStyle;
    if (typeof style === 'string' && style) found.set(style, 'paragraph');
    for (const mark of node.marks ?? []) {
      const markStyle = mark.attrs?.styleName ?? mark.attrs?.characterStyle;
      if (typeof markStyle === 'string' && markStyle) found.set(markStyle, 'character');
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk((doc ?? { type: 'doc', content: [] }) as DocNode);
  if (!found.has('Normal')) found.set('Normal', 'paragraph');
  return [...found.entries()].map(([name, kind]) => ({ name, kind }));
}

/* ---------------- Preparation / render manifest ---------------- */

export interface PrintPreparation {
  doc: unknown;
  fieldsUpdated: number;
  linkedDataUpdated: number;
  hiddenRunsRemoved: number;
  includeMarkup: boolean;
  includeBackground: boolean;
}

/**
 * Prepare the document for printing: update fields (and linked
 * data fields) before printing when requested, strip hidden-text
 * runs unless printing hidden text. Markup/background inclusion is
 * reported for the renderer.
 */
export function prepareDocForPrint(
  doc: unknown,
  rawSettings: unknown,
  fieldContext: FieldContext = {},
): PrintPreparation {
  const settings = normalizePrintSettings(rawSettings);
  let prepared: unknown = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] }));
  let fieldsUpdated = 0;
  let linkedDataUpdated = 0;
  if (settings.updateFields || settings.updateLinkedData) {
    const { doc: updated, report } = updateAllFields(prepared, fieldContext);
    prepared = updated;
    fieldsUpdated = settings.updateFields ? report.length : 0;
    linkedDataUpdated = settings.updateLinkedData
      ? report.filter((entry) =>
          /LINK|INCLUDETEXT|INCLUDEPICTURE|DATABASE/i.test(entry.instruction ?? ''),
        ).length
      : 0;
  }
  let hiddenRunsRemoved = 0;
  if (!settings.printHiddenText) {
    const strip = (node: DocNode): DocNode => ({
      ...node,
      content: (node.content ?? [])
        .filter((child) => {
          const hidden = (child.marks ?? []).some((mark) => mark.type === 'hiddenText');
          if (hidden) hiddenRunsRemoved += 1;
          return !hidden;
        })
        .map(strip),
    });
    prepared = strip(prepared as DocNode);
  }
  return {
    doc: prepared,
    fieldsUpdated,
    linkedDataUpdated,
    hiddenRunsRemoved,
    includeMarkup: settings.printMarkup,
    includeBackground: settings.printBackground,
  };
}

/**
 * Sheet/placement manifest the server renderer consumes. Print
 * pagination is the PDF-export pagination: same page setup and
 * resolved layout, overrides applied on top.
 */
export function printRenderManifest(plan: PrintJobPlan, pageSetup?: PageSetup) {
  const setup: PageSetup = {
    ...(pageSetup ?? {
      paper: 'a4',
      marginCm: 2.5,
      fontFamily: 'DejaVu Serif',
      fontSizePt: 11,
      header: '',
      footer: '',
      pageNumbers: true,
    }),
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
  };
  const layout = resolveLayout(setup);
  return {
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
    pageWidthCm: layout.widthCm,
    pageHeightCm: layout.heightCm,
    marginCm: setup.marginCm,
    scalePercent: plan.summary.scalePercent,
    duplex: plan.settings.duplex,
    booklet: plan.settings.booklet,
    sheets: plan.sheets.map((sheet, index) => ({
      sheet: index + 1,
      copy: sheet.copy,
      source: sheet.front.source,
      sides: [sheet.front, sheet.back]
        .filter((side): side is PrintSide => side !== null)
        .map((side) => side.placements),
    })),
  };
}

/** Map print settings onto PDF-export options (Print to PDF parity). */
export function printToPdfOptions(rawSettings: unknown, info: PrintDocInfo) {
  const plan = planPrintJob({ ...(rawSettings as object), printerId: 'print-to-pdf' }, info);
  return {
    paper: plan.summary.paper,
    orientation: plan.summary.orientation,
    pages: plan.selectedPages,
    scalePercent: plan.summary.scalePercent,
    pagesPerSheet: plan.settings.booklet ? 2 : plan.settings.pagesPerSheet,
    booklet: plan.settings.booklet,
    printMarkup: plan.settings.printMarkup,
    printHiddenText: plan.settings.printHiddenText,
    printBackground: plan.settings.printBackground,
    updateFields: plan.settings.updateFields,
  };
}

/* ---------------- Preview ---------------- */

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

export function previewModel(plan: PrintJobPlan, zoomPercent = 100, pageSetup?: PageSetup) {
  const manifest = printRenderManifest(plan, pageSetup);
  const zoom = Math.min(400, Math.max(10, zoomPercent)) / 100;
  const pxPerCm = 37.8; // CSS px per cm at 96dpi
  const pages: PreviewPage[] = [];
  plan.sheets.forEach((sheet, index) => {
    const sides: Array<['front' | 'back', PrintSide | null]> = [
      ['front', sheet.front],
      ['back', sheet.back],
    ];
    for (const [side, value] of sides) {
      if (!value) continue;
      pages.push({
        sheet: index + 1,
        side,
        placements: value.placements,
        widthPx: Math.round(manifest.pageWidthCm * pxPerCm * zoom),
        heightPx: Math.round(manifest.pageHeightCm * pxPerCm * zoom),
        rulerTicksCm: Array.from(
          { length: Math.floor(manifest.pageWidthCm) + 1 },
          (_, tick) => tick,
        ),
      });
    }
  });
  return { pages, marginCm: manifest.marginCm, zoomPercent: Math.round(zoom * 100) };
}

export function printingCatalogue() {
  return {
    printers: PRINTERS,
    papers: PAPER_NAMES.map((paper) => ({ paper, ...CONTRACT_PAPER_CM[paper] })),
    sources: [...PAPER_SOURCES],
    rangeModes: ['all', 'current', 'custom'],
    pageFilters: ['all', 'odd', 'even'],
    printWhat: PRINT_WHAT.map((what) => ({ what, title: PRINT_WHAT_TITLES[what] })),
    duplexModes: ['one-sided', 'flip-long-edge', 'flip-short-edge'],
    pagesPerSheet: [...PAGES_PER_SHEET],
    defaults: DEFAULT_PRINT_SETTINGS,
  };
}
