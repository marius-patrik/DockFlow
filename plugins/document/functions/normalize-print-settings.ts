import { printerById } from './printer-by-id';
import {
  PAGES_PER_SHEET,
  PAPER_NAMES,
  PAPER_SOURCES,
  type PagesPerSheet,
  type PaperName,
  type PaperSource,
  PRINT_WHAT,
  type PrintSettings,
} from './printing';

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
