import { GRID } from '@dockflow/plugin-pcb/functions/symbol-editor/symbol-editor-types';
import { bookletSides } from './booklet-sides';
import { normalizePrintSettings } from './normalize-print-settings';
import { parsePageRange } from './parse-page-range';
import { printerById } from './printer-by-id';
import type {
  PagePlacement,
  PagesPerSheet,
  PaperName,
  PrintDocInfo,
  PrintJobPlan,
  PrintSheet,
} from './printing';
import { scaleToPaperPercent } from './scale-to-paper-percent';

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
