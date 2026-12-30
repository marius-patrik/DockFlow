import { formatA1Range } from './format-a1-range';
import { omitUndefined, type PartialUndefined } from './omit-undefined';
import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import {
  blankOutline,
  blankPageSetup,
  columnLetters,
  type SheetPageSetup,
  type SheetPaperSize,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';

/**
 * Page Layout > Page Setup & Scale to Fit engine
 * (.agents/notes/requirements/sheet-page-setup.md). Pure functions over
 * SheetWorkbook; procedures run them server-side. Row page breaks
 * share the slice-14 outline store; column breaks live on the setup.
 */

export const PAPER_SIZES: { id: SheetPaperSize; code: number; label: string }[] = [
  { id: 'letter', code: 1, label: 'Letter' },
  { id: 'tabloid', code: 3, label: 'Tabloid' },
  { id: 'legal', code: 5, label: 'Legal' },
  { id: 'statement', code: 6, label: 'Statement' },
  { id: 'executive', code: 7, label: 'Executive' },
  { id: 'a3', code: 8, label: 'A3' },
  { id: 'a4', code: 9, label: 'A4' },
  { id: 'a5', code: 11, label: 'A5' },
  { id: 'b4', code: 12, label: 'B4 (JIS)' },
  { id: 'b5', code: 13, label: 'B5 (JIS)' },
  { id: 'envelope10', code: 20, label: 'Envelope #10' },
  { id: 'envelopeDl', code: 27, label: 'Envelope DL' },
  { id: 'envelopeC5', code: 28, label: 'Envelope C5' },
  { id: 'envelopeMonarch', code: 37, label: 'Envelope Monarch' },
];

export function paperSizeCode(id: SheetPaperSize): number {
  return PAPER_SIZES.find((paper) => paper.id === id)?.code ?? 1;
}

export function paperSizeFromCode(code: number | undefined): SheetPaperSize {
  return PAPER_SIZES.find((paper) => paper.code === code)?.id ?? 'letter';
}

export type MarginPreset = 'normal' | 'wide' | 'narrow';

/** Excel margin presets, inches. */
export const MARGIN_PRESETS: Record<MarginPreset, SheetPageSetup['margins']> = {
  normal: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
  wide: { left: 1, right: 1, top: 1, bottom: 1, header: 0.5, footer: 0.5 },
  narrow: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 },
};

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function pickSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet =
    (sheetName &&
      Object.values(workbook.sheets).find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
      )) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  if (sheetName && sheet.name.toLowerCase() !== sheetName.toLowerCase())
    throw new Error(`Sheet not found: ${sheetName}`);
  sheet.pageSetup ??= blankPageSetup();
  sheet.outline ??= blankOutline();
  return sheet;
}

function validateSetup(setup: SheetPageSetup): SheetPageSetup {
  const margins = setup.margins;
  for (const [key, value] of Object.entries(margins)) {
    if (!Number.isFinite(value) || value < 0 || value > 10)
      throw new Error(`Margin ${key} must be between 0 and 10 inches`);
  }
  // Excel keeps the header/footer inside the top/bottom margins.
  if (margins.header > margins.top) throw new Error('Header margin exceeds top margin');
  if (margins.footer > margins.bottom) throw new Error('Footer margin exceeds bottom margin');
  if (setup.scale < 10 || setup.scale > 400) throw new Error('Scale must be 10–400%');
  if (setup.fitToWidth < 0 || setup.fitToHeight < 0)
    throw new Error('Fit dimensions cannot be negative');
  if (setup.firstPageNumber !== undefined && setup.firstPageNumber < 0)
    throw new Error('First page number cannot be negative');
  setup.columnBreaks = [...new Set(setup.columnBreaks.filter((c) => c > 0))].sort((a, b) => a - b);
  return setup;
}

export interface PageSetupInfo {
  sheet: string;
  setup: SheetPageSetup;
  /** Manual row breaks (0-based, break before the row), outline store. */
  rowBreaks: number[];
  printAreaRefs: string[];
  /** Screen-only background picture readout (bytes decoded size). */
  backgroundPicture?: { name: string; mediaType: string; bytes: number } | undefined;
  summary: string;
}

export function pageSetupInfo(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
): PageSetupInfo {
  const sheet = pickSheet(workbook, options.sheetName);
  const setup = sheet.pageSetup;
  const paper = PAPER_SIZES.find((p) => p.id === setup.paperSize)?.label ?? setup.paperSize;
  const scaling = setup.fitToPage
    ? `fit ${setup.fitToWidth || '∞'}×${setup.fitToHeight || '∞'}`
    : `${setup.scale}%`;
  return {
    sheet: sheet.name,
    setup: structuredClone(setup),
    rowBreaks: [...(sheet.outline.rowBreaks ?? [])].sort((a, b) => a - b),
    printAreaRefs: setup.printArea.map(formatA1Range),
    backgroundPicture: setup.backgroundPicture
      ? {
          name: setup.backgroundPicture.name,
          mediaType: setup.backgroundPicture.mediaType,
          bytes: base64ByteLength(setup.backgroundPicture.dataBase64),
        }
      : undefined,
    summary: `${paper} ${setup.orientation}, ${scaling}`,
  };
}

export type PageSetupPatch = PartialUndefined<
  Omit<
    SheetPageSetup,
    'margins' | 'printArea' | 'printTitles' | 'columnBreaks' | 'headerFooter' | 'backgroundPicture'
  >
> & {
  margins?: PartialUndefined<SheetPageSetup['margins']> | undefined;
};

export function setPageSetup(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; patch: PageSetupPatch },
): { workbook: SheetWorkbook; setup: SheetPageSetup } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const { margins, ...rest } = options.patch;
  sheet.pageSetup = validateSetup({
    ...sheet.pageSetup,
    ...omitUndefined(rest),
    margins: { ...sheet.pageSetup.margins, ...omitUndefined(margins ?? {}) },
  });
  return { workbook: next, setup: structuredClone(sheet.pageSetup) };
}

export function applyMarginPreset(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; preset: MarginPreset },
): { workbook: SheetWorkbook; setup: SheetPageSetup } {
  return setPageSetup(workbook, {
    sheetName: options.sheetName,
    patch: { margins: { ...MARGIN_PRESETS[options.preset] } },
  });
}

function requirePrintRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid print area range: ${text}`);
  if (
    /^\$?[A-Za-z]{1,3}(:\$?[A-Za-z]{1,3})?$/.test(text.trim()) ||
    /^\$?\d+(:\$?\d+)?$/.test(text.trim())
  )
    throw new Error(`Print area must be a bounded range: ${text}`);
  return range;
}

/** Set (ranges given) or clear (empty/omitted) the print area. */
export function setPrintArea(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; ranges?: string[] | undefined },
): { workbook: SheetWorkbook; printAreaRefs: string[] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.pageSetup.printArea = (options.ranges ?? []).map(requirePrintRange);
  return { workbook: next, printAreaRefs: sheet.pageSetup.printArea.map(formatA1Range) };
}

function parseTitleRows(text: string): { start: number; end: number } {
  const match = /^\$?(\d+)(?::\$?(\d+))?$/.exec(text.trim());
  if (!match) throw new Error(`Invalid repeat rows: ${text}`);
  const a = Number(match[1]) - 1;
  const b = Number(match[2] ?? match[1]) - 1;
  if (a < 0 || b < 0) throw new Error(`Invalid repeat rows: ${text}`);
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

function parseTitleColumns(text: string): { start: number; end: number } {
  const match = /^\$?([A-Za-z]{1,3})(?::\$?([A-Za-z]{1,3}))?$/.exec(text.trim());
  if (!match) throw new Error(`Invalid repeat columns: ${text}`);
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid repeat columns: ${text}`);
  return { start: range.startColumn, end: range.endColumn };
}

/**
 * Set/clear print titles. `rows: '1:2'`, `columns: 'A:B'`; null
 * clears that axis, undefined leaves it unchanged.
 */
export function setPrintTitles(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    rows?: string | null | undefined;
    columns?: string | null | undefined;
  },
): { workbook: SheetWorkbook; printTitles: SheetPageSetup['printTitles'] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const titles = { ...sheet.pageSetup.printTitles };
  if (options.rows !== undefined)
    titles.rows = options.rows === null ? undefined : parseTitleRows(options.rows);
  if (options.columns !== undefined)
    titles.columns = options.columns === null ? undefined : parseTitleColumns(options.columns);
  sheet.pageSetup.printTitles = titles;
  return { workbook: next, printTitles: structuredClone(titles) };
}

export function printTitlesRefs(setup: SheetPageSetup): {
  rows?: string | undefined;
  columns?: string | undefined;
} {
  const { rows, columns } = setup.printTitles;
  return {
    rows: rows ? `${rows.start + 1}:${rows.end + 1}` : undefined,
    columns: columns ? `${columnLetters(columns.start)}:${columnLetters(columns.end)}` : undefined,
  };
}

/** Insert/remove a manual break before 0-based row/column `index`. */
export function setPageBreak(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    axis: 'rows' | 'columns';
    index: number;
    present?: boolean | undefined;
  },
): { workbook: SheetWorkbook; rowBreaks: number[]; columnBreaks: number[] } {
  if (!Number.isInteger(options.index) || options.index < 1)
    throw new Error('Page break index must be a positive row/column number');
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const present = options.present !== false;
  const list = options.axis === 'rows' ? sheet.outline.rowBreaks : sheet.pageSetup.columnBreaks;
  const updated = present
    ? [...new Set([...list, options.index])].sort((a, b) => a - b)
    : list.filter((entry) => entry !== options.index);
  if (options.axis === 'rows') sheet.outline.rowBreaks = updated;
  else sheet.pageSetup.columnBreaks = updated;
  return {
    workbook: next,
    rowBreaks: [...sheet.outline.rowBreaks].sort((a, b) => a - b),
    columnBreaks: [...sheet.pageSetup.columnBreaks].sort((a, b) => a - b),
  };
}

export function resetPageBreaks(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
): { workbook: SheetWorkbook; removed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const removed = sheet.outline.rowBreaks.length + sheet.pageSetup.columnBreaks.length;
  sheet.outline.rowBreaks = [];
  sheet.pageSetup.columnBreaks = [];
  return { workbook: next, removed };
}

export function setHeaderFooter(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    patch: PartialUndefined<SheetPageSetup['headerFooter']>;
  },
): { workbook: SheetWorkbook; headerFooter: SheetPageSetup['headerFooter'] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.pageSetup.headerFooter = {
    ...sheet.pageSetup.headerFooter,
    ...omitUndefined(options.patch),
  };
  return { workbook: next, headerFooter: structuredClone(sheet.pageSetup.headerFooter) };
}

export interface HeaderFooterContext {
  page: number;
  pages: number;
  /** ISO date/datetime for &D/&T; defaults to now. */
  date?: string | undefined;
  fileName?: string | undefined;
  path?: string | undefined;
}

/**
 * Expand Excel header/footer codes for one page. Returns the
 * left/centre/right sections. Font codes (&"name,style", &size,
 * &Kcolour, &B/&I/&U toggles) are stripped for the text rendering;
 * &G reports `hasPicture` and renders as empty text.
 */
export function renderHeaderFooterText(
  text: string,
  context: HeaderFooterContext & { sheetName: string },
): { left: string; center: string; right: string; hasPicture: boolean } {
  const when = context.date ? new Date(context.date) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const replacements = new Map<string, string>([
    ['P', String(context.page)],
    ['N', String(context.pages)],
    ['D', `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`],
    ['T', `${pad(when.getHours())}:${pad(when.getMinutes())}`],
    ['F', context.fileName ?? ''],
    ['A', context.sheetName],
    ['Z', context.path ?? ''],
    ['&', '&'],
  ]);
  const sections = { left: '', center: '', right: '' };
  let current: keyof typeof sections = 'center';
  let hasPicture = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (ch !== '&') {
      sections[current] += ch;
      continue;
    }
    const code = text[i + 1];
    if (code === undefined) break;
    i++;
    const upper = code.toUpperCase();
    if (upper === 'L' || upper === 'C' || upper === 'R') {
      current = upper === 'L' ? 'left' : upper === 'C' ? 'center' : 'right';
    } else if (upper === 'G') {
      hasPicture = true;
    } else if (replacements.has(upper)) {
      sections[current] += replacements.get(upper);
    } else {
      const skipped = skipFontCode(text, i, code);
      if (skipped === null) sections[current] += `&${code}`;
      else i = skipped;
    }
  }
  return { ...sections, hasPicture };
}

/**
 * Index after a font code at `i` (&"name,style", &Kcolour, &<size>,
 * &B/&I/&U toggles), or null when `code` is not a font code.
 */
function skipFontCode(text: string, i: number, code: string): number | null {
  const upper = code.toUpperCase();
  if (code === '"') {
    const end = text.indexOf('"', i + 1);
    return end === -1 ? text.length : end;
  }
  if (upper === 'K') {
    const rest = text.slice(i + 1);
    const match = /^[0-9A-Fa-f]{6}/.exec(rest) ?? /^\d{2}[+-]\d{3}/.exec(rest);
    return match ? i + match[0].length : i;
  }
  if (/\d/.test(code)) {
    let j = i;
    while (j + 1 < text.length && /\d/.test(text[j + 1] as string)) j++;
    return j;
  }
  return 'BIUESXY'.includes(upper) ? i : null;
}

/** Pick odd/even/first header+footer for a page and render both. */
export function renderHeaderFooter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } & HeaderFooterContext,
): {
  header: ReturnType<typeof renderHeaderFooterText>;
  footer: ReturnType<typeof renderHeaderFooterText>;
} {
  const sheet = pickSheet(workbook, options.sheetName);
  const hf = sheet.pageSetup.headerFooter;
  const first = hf.differentFirst && options.page === (sheet.pageSetup.firstPageNumber ?? 1);
  const even = !first && hf.differentOddEven && options.page % 2 === 0;
  const headerText = first ? hf.firstHeader : even ? hf.evenHeader : hf.oddHeader;
  const footerText = first ? hf.firstFooter : even ? hf.evenFooter : hf.oddFooter;
  const context = {
    ...options,
    sheetName: sheet.name,
    fileName: options.fileName ?? workbook.name,
  };
  return {
    header: renderHeaderFooterText(headerText, context),
    footer: renderHeaderFooterText(footerText, context),
  };
}

/** Copy page setup (incl. print area/titles/breaks) to other sheets. */
export function copyPageSetup(
  workbook: SheetWorkbook,
  options: { fromSheetName?: string | undefined; toSheetNames?: string[] | undefined } = {},
): { workbook: SheetWorkbook; copiedTo: string[] } {
  const next = clone(workbook);
  const source = pickSheet(next, options.fromSheetName);
  const targets = options.toSheetNames?.length
    ? options.toSheetNames.map((name) => pickSheet(next, name))
    : next.sheetOrder
        .map((id) => next.sheets[id])
        .filter((sheet): sheet is SheetWorksheet => Boolean(sheet) && sheet?.id !== source.id);
  const copiedTo: string[] = [];
  for (const target of targets) {
    if (target.id === source.id) continue;
    target.pageSetup = structuredClone(source.pageSetup);
    target.outline ??= blankOutline();
    target.outline.rowBreaks = [...source.outline.rowBreaks];
    copiedTo.push(target.name);
  }
  return { workbook: next, copiedTo };
}

export type SheetBackgroundPicture = NonNullable<SheetPageSetup['backgroundPicture']>;

/** Decoded-size cap for a sheet background picture (Excel has none;
 * the workbook JSON carries the bytes, so keep it bounded). */
export const BACKGROUND_PICTURE_MAX_BYTES = 8 * 1024 * 1024;

const BACKGROUND_MAGIC: Record<SheetBackgroundPicture['mediaType'], number[]> = {
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/gif': [0x47, 0x49, 0x46, 0x38],
  'image/bmp': [0x42, 0x4d],
};

function base64ByteLength(dataBase64: string): number {
  const padding = dataBase64.endsWith('==') ? 2 : dataBase64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor(dataBase64.length / 4) * 3 - padding);
}

/**
 * Validate a background picture: supported raster type, strict
 * base64, decoded size within the cap, and magic bytes matching the
 * declared media type (a renamed file is refused by name).
 */
export function validateBackgroundPicture(picture: SheetBackgroundPicture): SheetBackgroundPicture {
  const name = picture.name.trim();
  if (!name) throw new Error('Background picture needs a file name');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(picture.dataBase64) || picture.dataBase64.length % 4 !== 0)
    throw new Error('Background picture data is not valid base64');
  const bytes = base64ByteLength(picture.dataBase64);
  if (bytes === 0) throw new Error('Background picture is empty');
  if (bytes > BACKGROUND_PICTURE_MAX_BYTES)
    throw new Error(
      `Background picture is ${bytes} bytes; the limit is ${BACKGROUND_PICTURE_MAX_BYTES}`,
    );
  let head: string;
  try {
    head = atob(picture.dataBase64.slice(0, 16));
  } catch {
    throw new Error('Background picture data is not valid base64');
  }
  const magic = BACKGROUND_MAGIC[picture.mediaType];
  if (!magic || magic.some((byte, i) => head.charCodeAt(i) !== byte))
    throw new Error(`Background picture bytes do not match ${picture.mediaType}`);
  return { name, mediaType: picture.mediaType, dataBase64: picture.dataBase64 };
}

/**
 * Set (picture given) or clear (null) the sheet background picture
 * (Page Layout > Background / Delete Background). Screen only: it
 * tiles behind the grid and never prints.
 */
export function setBackgroundPicture(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    picture: SheetBackgroundPicture | null;
  },
): {
  workbook: SheetWorkbook;
  backgroundPicture: { name: string; mediaType: string; bytes: number } | null;
} {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (options.picture === null) {
    delete sheet.pageSetup.backgroundPicture;
    return { workbook: next, backgroundPicture: null };
  }
  const picture = validateBackgroundPicture(options.picture);
  sheet.pageSetup.backgroundPicture = picture;
  return {
    workbook: next,
    backgroundPicture: {
      name: picture.name,
      mediaType: picture.mediaType,
      bytes: base64ByteLength(picture.dataBase64),
    },
  };
}
