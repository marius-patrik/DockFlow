import { parseA1Range } from './sheet-a1-range';
import { applyCellFormat, type SheetFormatPatch } from './sheet-format';
import type { SheetCellStyle, SheetTableStyle, SheetWorkbook } from './sheet-model';

/**
 * Home Styles engine (slice 12, .agents/notes/requirements/sheet-styles.md): Excel
 * built-in cell styles, custom styles / built-in overrides on the
 * workbook, merge-from-workbook, and the Format-as-Table gallery
 * (Light/Medium/Dark) + custom table styles. Pure over SheetWorkbook;
 * application goes through the slice-11 formatting engine.
 */

export interface CellStyleEntry {
  name: string;
  category: string;
  builtin: boolean;
  /** True when a workbook override replaces the built-in definition. */
  overridden: boolean;
  patch: SheetFormatPatch;
  protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
}

const ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

/** Built-in cell-style type scale (pt), shared by this catalogue and
 * sheet-cell-style-catalogue.ts so Title/Heading sizes cannot drift. */
export const SHEET_STYLE_FONT_SIZE = { title: 18, heading1: 15, heading2: 13 } as const;

/** Mix a hex colour toward white by `amount` (0..1). */
export function tint(hex: string, amount: number): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const mix = (channel: number) =>
    Math.round(channel + (255 - channel) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}

function builtinStyles(): { name: string; category: string; patch: SheetFormatPatch }[] {
  const styles: { name: string; category: string; patch: SheetFormatPatch }[] = [
    { name: 'Normal', category: 'Good, Bad and Neutral', patch: { clearFormats: true } },
    {
      name: 'Good',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#c6efce', fontColor: '#006100' },
    },
    {
      name: 'Bad',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#ffc7ce', fontColor: '#9c0006' },
    },
    {
      name: 'Neutral',
      category: 'Good, Bad and Neutral',
      patch: { fillColor: '#ffeb9c', fontColor: '#9c6500' },
    },
    {
      name: 'Input',
      category: 'Data and Model',
      patch: {
        fillColor: '#ffcc99',
        fontColor: '#3f3f76',
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Output',
      category: 'Data and Model',
      patch: {
        fillColor: '#f2f2f2',
        fontColor: '#3f3f3f',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Calculation',
      category: 'Data and Model',
      patch: {
        fillColor: '#f2f2f2',
        fontColor: '#fa7d00',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Check Cell',
      category: 'Data and Model',
      patch: {
        fillColor: '#a9d08e',
        fontColor: '#ffffff',
        bold: true,
        border: { preset: 'all', color: '#7f7f7f' },
      },
    },
    {
      name: 'Linked Cell',
      category: 'Data and Model',
      patch: {
        fontColor: '#fa7d00',
        border: { preset: 'bottom', style: 'double', color: '#fa7d00' },
      },
    },
    {
      name: 'Explanatory Text',
      category: 'Data and Model',
      patch: { fontColor: '#7f7f7f', italic: true },
    },
    {
      name: 'Note',
      category: 'Data and Model',
      patch: { fillColor: '#ffffcc', border: { preset: 'all', color: '#bfbfbf' } },
    },
    {
      name: 'Warning Text',
      category: 'Data and Model',
      patch: { fontColor: '#ff0000' },
    },
    {
      name: 'Title',
      category: 'Titles and Headings',
      patch: { fontSize: SHEET_STYLE_FONT_SIZE.title, fontColor: '#44546a' },
    },
    {
      name: 'Heading 1',
      category: 'Titles and Headings',
      patch: {
        fontSize: SHEET_STYLE_FONT_SIZE.heading1,
        bold: true,
        fontColor: '#44546a',
        border: { preset: 'bottom', color: '#44546a' },
      },
    },
    {
      name: 'Heading 2',
      category: 'Titles and Headings',
      patch: {
        fontSize: SHEET_STYLE_FONT_SIZE.heading2,
        bold: true,
        fontColor: '#44546a',
        border: { preset: 'bottom', color: '#d0d7e3' },
      },
    },
    {
      name: 'Heading 3',
      category: 'Titles and Headings',
      patch: { bold: true, fontColor: '#44546a' },
    },
    {
      name: 'Heading 4',
      category: 'Titles and Headings',
      patch: { italic: true, fontColor: '#44546a' },
    },
    {
      name: 'Total',
      category: 'Titles and Headings',
      patch: { bold: true, border: { preset: 'top', color: '#44546a' } },
    },
  ];
  ACCENTS.forEach((accent, i) => {
    styles.push({
      name: `Accent${i + 1}`,
      category: 'Themed Cell Styles',
      patch: { fillColor: accent, fontColor: '#ffffff' },
    });
    for (const pct of [20, 40, 60]) {
      styles.push({
        name: `Accent${i + 1} ${pct}%`,
        category: 'Themed Cell Styles',
        patch: { fillColor: tint(accent, 1 - pct / 100), fontColor: '#000000' },
      });
    }
  });
  styles.push(
    { name: 'Currency', category: 'Number Format', patch: { numberFormat: 'accounting' } },
    {
      name: 'Currency [0]',
      category: 'Number Format',
      patch: { numberFormat: '_("$"* #,##0_);_("$"* (#,##0);_("$"* "-"??_);_(@_)' },
    },
    { name: 'Comma', category: 'Number Format', patch: { numberFormat: 'comma' } },
    { name: 'Comma [0]', category: 'Number Format', patch: { numberFormat: '#,##0' } },
    { name: 'Percent', category: 'Number Format', patch: { numberFormat: 'percent0' } },
    {
      name: 'Hyperlink',
      category: 'Number Format',
      patch: { fontColor: '#0563c1', underline: 'single' },
    },
    {
      name: 'Followed Hyperlink',
      category: 'Number Format',
      patch: { fontColor: '#954f72', underline: 'single' },
    },
  );
  return styles;
}

export const BUILTIN_CELL_STYLES = builtinStyles();

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function cellStyleCatalogue(workbook?: SheetWorkbook): { styles: CellStyleEntry[] } {
  const custom = workbook?.cellStyles ?? [];
  const styles: CellStyleEntry[] = BUILTIN_CELL_STYLES.map((builtin) => {
    const override = custom.find((c) => sameName(c.name, builtin.name));
    return {
      name: builtin.name,
      category: builtin.category,
      builtin: true,
      overridden: Boolean(override),
      patch:
        override &&
        (Object.keys(override.patch ?? {}).length || Object.keys(override.format ?? {}).length)
          ? ((override.patch ?? override.format) as SheetFormatPatch)
          : builtin.patch,
      ...(override?.protection ? { protection: override.protection } : {}),
    };
  });
  for (const entry of custom) {
    if (BUILTIN_CELL_STYLES.some((b) => sameName(b.name, entry.name))) continue;
    styles.push({
      name: entry.name,
      category: entry.category ?? 'Custom',
      builtin: false,
      overridden: false,
      patch: (entry.patch ?? entry.format ?? {}) as SheetFormatPatch,
      ...(entry.protection ? { protection: entry.protection } : {}),
    });
  }
  return { styles };
}

function findStyle(workbook: SheetWorkbook, styleName: string): CellStyleEntry {
  const found = cellStyleCatalogue(workbook).styles.find((s) => sameName(s.name, styleName));
  if (!found) throw new Error(`Cell style not found: ${styleName}`);
  return found;
}

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; styleName: string },
): { workbook: SheetWorkbook; formatted: number; styleName: string } {
  const style = findStyle(workbook, options.styleName);
  const result = applyCellFormat(workbook, {
    sheetName: options.sheetName,
    range: options.range,
    format: style.patch,
  });
  return { ...result, styleName: style.name };
}

const BORDER_STYLE_BY_CODE: Record<number, NonNullable<SheetFormatPatch['border']>['style']> = {
  1: 'thin',
  2: 'hair',
  3: 'dotted',
  4: 'dashed',
  5: 'dashDot',
  6: 'dashDotDot',
  7: 'double',
  8: 'medium',
  9: 'mediumDashed',
  10: 'mediumDashDot',
  11: 'mediumDashDotDot',
  12: 'slantDashDot',
  13: 'thick',
};

/** Decode a resolved Univer style object into a format patch. */
export function patchFromStyleObject(style: Record<string, unknown>): SheetFormatPatch {
  const patch: SheetFormatPatch = {};
  if (typeof style.ff === 'string') patch.fontFamily = style.ff;
  if (typeof style.fs === 'number') patch.fontSize = style.fs;
  if (style.bl !== undefined) patch.bold = style.bl === 1;
  if (style.it !== undefined) patch.italic = style.it === 1;
  const ul = style.ul as { t?: number } | undefined;
  if (ul?.t) {
    patch.underline =
      ({ 12: 'single', 10: 'double', 18: 'singleAccounting', 19: 'doubleAccounting' } as const)[
        ul.t as 12
      ] ?? 'single';
  }
  if (style.st) patch.strikethrough = true;
  if (style.va === 2) patch.baseline = 'subscript';
  if (style.va === 3) patch.baseline = 'superscript';
  const rgb = (value: unknown) =>
    value && typeof value === 'object' && typeof (value as { rgb?: unknown }).rgb === 'string'
      ? ((value as { rgb: string }).rgb as string)
      : undefined;
  const fontColor = rgb(style.cl);
  if (fontColor) patch.fontColor = fontColor;
  const fillColor = rgb(style.bg);
  if (fillColor) patch.fillColor = fillColor;
  const horizontal = {
    1: 'left',
    2: 'center',
    3: 'right',
    4: 'justify',
    6: 'distributed',
  } as const;
  if (typeof style.ht === 'number' && horizontal[style.ht as 1]) {
    patch.horizontal = horizontal[style.ht as 1];
  }
  if (typeof style.dockflowHorizontal === 'string') {
    patch.horizontal = style.dockflowHorizontal as SheetFormatPatch['horizontal'];
  }
  const vertical = { 1: 'top', 2: 'middle', 3: 'bottom' } as const;
  if (typeof style.vt === 'number' && vertical[style.vt as 1])
    patch.vertical = vertical[style.vt as 1];
  if (typeof style.dockflowVertical === 'string') {
    patch.vertical = style.dockflowVertical as SheetFormatPatch['vertical'];
  }
  if (style.tb === 3) patch.wrap = true;
  if (style.stf === 1) patch.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') patch.indent = style.dockflowIndent;
  const tr = style.tr as { a?: number; v?: number } | undefined;
  if (tr?.v === 1) patch.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) patch.orientation = tr.a;
  if (style.td === 1) patch.textDirection = 'ltr';
  if (style.td === 2) patch.textDirection = 'rtl';
  const pattern = (style.n as { pattern?: string } | undefined)?.pattern;
  if (pattern) patch.numberFormat = pattern;
  const bd = style.bd as Record<string, { s?: number; cl?: unknown }> | undefined;
  if (bd && Object.keys(bd).length) {
    const first = Object.values(bd)[0];
    patch.border = {
      style: (first?.s && BORDER_STYLE_BY_CODE[first.s]) || 'thin',
      color: rgb(first?.cl) ?? '#000000',
      edges: {
        top: Boolean(bd.t),
        right: Boolean(bd.r),
        bottom: Boolean(bd.b),
        left: Boolean(bd.l),
        diagonalDown: Boolean(bd.tl_br),
        diagonalUp: Boolean(bd.bl_tr),
      },
    };
  }
  return patch;
}

function captureFromRange(
  workbook: SheetWorkbook,
  sheetName: string | undefined,
  range: string,
): SheetFormatPatch {
  const parsed = parseA1Range(range);
  if (!parsed) throw new Error(`Invalid range: ${range}`);
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  const cell = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  if (!cell?.s) return {};
  const resolved =
    typeof cell.s === 'string'
      ? ((workbook.styles[cell.s] as Record<string, unknown> | undefined) ?? {})
      : cell.s;
  return patchFromStyleObject(resolved);
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    category?: string | undefined;
    patch?: SheetFormatPatch | undefined;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
    fromRange?: string | undefined;
    sheetName?: string | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = options.name.trim();
  if (!name) throw new Error('Style name is required');
  const patch =
    options.patch ??
    (options.fromRange
      ? captureFromRange(workbook, options.sheetName, options.fromRange)
      : undefined);
  if (!patch) throw new Error('Provide a format patch or a source range');
  const next = clone(workbook);
  const entry: SheetCellStyle = {
    name,
    ...(options.category ? { category: options.category } : {}),
    patch: patch as Record<string, unknown>,
    format: patch as SheetCellStyle['format'],
    ...(options.protection ? { protection: options.protection } : {}),
  };
  const index = next.cellStyles.findIndex((c) => sameName(c.name, name));
  if (index >= 0) next.cellStyles[index] = entry;
  else next.cellStyles.push(entry);
  return { workbook: next, style: entry };
}

export function duplicateCellStyle(
  workbook: SheetWorkbook,
  options: { styleName: string; newName?: string | undefined },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const source = findStyle(workbook, options.styleName);
  let name = options.newName?.trim() || `${source.name} Copy`;
  const taken = (candidate: string) =>
    cellStyleCatalogue(workbook).styles.some((s) => sameName(s.name, candidate));
  if (options.newName && taken(name)) throw new Error(`Cell style already exists: ${name}`);
  let counter = 2;
  while (taken(name)) name = `${source.name} Copy ${counter++}`;
  return upsertCellStyle(workbook, {
    name,
    category: 'Custom',
    patch: structuredClone(source.patch),
    ...(source.protection ? { protection: source.protection } : {}),
  });
}

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { styleName: string },
): { workbook: SheetWorkbook; deleted: string; restoredBuiltin: boolean } {
  const next = clone(workbook);
  const index = next.cellStyles.findIndex((c) => sameName(c.name, options.styleName));
  if (index < 0) {
    if (BUILTIN_CELL_STYLES.some((b) => sameName(b.name, options.styleName))) {
      throw new Error(`Built-in style cannot be deleted: ${options.styleName}`);
    }
    throw new Error(`Cell style not found: ${options.styleName}`);
  }
  const [removed] = next.cellStyles.splice(index, 1);
  return {
    workbook: next,
    deleted: removed?.name ?? options.styleName,
    restoredBuiltin: BUILTIN_CELL_STYLES.some((b) => sameName(b.name, options.styleName)),
  };
}

export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: { source: SheetWorkbook; overwrite?: boolean | undefined },
): { workbook: SheetWorkbook; added: string[]; overwritten: string[]; skipped: string[] } {
  let next = clone(workbook);
  const added: string[] = [];
  const overwritten: string[] = [];
  const skipped: string[] = [];
  for (const entry of options.source.cellStyles ?? []) {
    const exists = next.cellStyles.some((c) => sameName(c.name, entry.name));
    if (exists && !options.overwrite) {
      skipped.push(entry.name);
      continue;
    }
    next = upsertCellStyle(next, {
      name: entry.name,
      ...(entry.category ? { category: entry.category } : {}),
      patch: (entry.patch ?? entry.format ?? {}) as SheetFormatPatch,
      ...(entry.protection ? { protection: entry.protection } : {}),
    }).workbook;
    (exists ? overwritten : added).push(entry.name);
  }
  return { workbook: next, added, overwritten, skipped };
}

// --- Table styles -----------------------------------------------------------

export interface TableStyleEntry {
  id: string;
  name: string;
  kind: 'light' | 'medium' | 'dark' | 'custom';
  headerFill: string;
  headerColor: string;
  bandFill: string;
  totalFill?: string | undefined;
}

const TABLE_ACCENTS = [
  '#000000',
  '#4472c4',
  '#ed7d31',
  '#a5a5a5',
  '#ffc000',
  '#5b9bd5',
  '#70ad47',
  '#264478',
  '#7f6000',
  '#375623',
  '#833c00',
];

function tableGallery(): TableStyleEntry[] {
  const styles: TableStyleEntry[] = [];
  // Light 1-21: white header, accent underline + light banding.
  for (let i = 1; i <= 21; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `light-${i}`,
      name: `Table Style Light ${i}`,
      kind: 'light',
      headerFill: '#ffffff',
      headerColor: accent === '#000000' ? '#000000' : accent,
      bandFill: tint(accent === '#000000' ? '#bfbfbf' : accent, 0.85),
    });
  }
  // Medium 1-28: solid accent header, white text, tinted banding.
  for (let i = 1; i <= 28; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `medium-${i}`,
      name: `Table Style Medium ${i}`,
      kind: 'medium',
      headerFill: accent,
      headerColor: '#ffffff',
      bandFill: tint(accent, 0.8),
      totalFill: tint(accent, 0.6),
    });
  }
  // Dark 1-11: near-black header, grey banding.
  for (let i = 1; i <= 11; i++) {
    const accent = TABLE_ACCENTS[(i - 1) % TABLE_ACCENTS.length] as string;
    styles.push({
      id: `dark-${i}`,
      name: `Table Style Dark ${i}`,
      kind: 'dark',
      headerFill: '#262626',
      headerColor: '#ffffff',
      bandFill: tint(accent === '#000000' ? '#808080' : accent, 0.75),
      totalFill: '#404040',
    });
  }
  return styles;
}

export const BUILTIN_TABLE_STYLES = tableGallery();

export function tableStyleCatalogue(workbook?: SheetWorkbook): { styles: TableStyleEntry[] } {
  const custom: TableStyleEntry[] = (workbook?.tableStyles ?? []).map((entry) => ({
    id: `custom:${entry.name}`,
    name: entry.name,
    kind: 'custom',
    headerFill: entry.headerFill,
    headerColor: entry.headerColor,
    bandFill: entry.bandFill,
    ...(entry.totalFill ? { totalFill: entry.totalFill } : {}),
  }));
  return { styles: [...BUILTIN_TABLE_STYLES, ...custom] };
}

export interface TableStyleOptions {
  headerRow?: boolean | undefined;
  totalRow?: boolean | undefined;
  bandedRows?: boolean | undefined;
  bandedColumns?: boolean | undefined;
  firstColumn?: boolean | undefined;
  lastColumn?: boolean | undefined;
  filterButtons?: boolean | undefined;
}

function columnRangeRef(
  range: { startColumn: number; endColumn: number },
  row: number,
  col: number,
) {
  void range;
  const letters = (index: number) => {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  };
  return `${letters(col)}${row + 1}`;
}

export function applyTableStyle(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    styleId: string;
    options?: TableStyleOptions | undefined;
  },
): { workbook: SheetWorkbook; formatted: number; styleName: string } {
  const style = tableStyleCatalogue(workbook).styles.find(
    (s) => s.id === options.styleId || sameName(s.name, options.styleId),
  );
  if (!style) throw new Error(`Table style not found: ${options.styleId}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const opts: Required<TableStyleOptions> = {
    headerRow: options.options?.headerRow ?? true,
    totalRow: options.options?.totalRow ?? false,
    bandedRows: options.options?.bandedRows ?? true,
    bandedColumns: options.options?.bandedColumns ?? false,
    firstColumn: options.options?.firstColumn ?? false,
    lastColumn: options.options?.lastColumn ?? false,
    filterButtons: options.options?.filterButtons ?? false,
  };
  let next = clone(workbook);
  let formatted = 0;
  const apply = (row: number, col: number, patch: SheetFormatPatch) => {
    const ref = columnRangeRef(parsed, row, col);
    const result = applyCellFormat(next, {
      sheetName: options.sheetName,
      range: ref,
      format: patch,
    });
    next = result.workbook;
    formatted += result.formatted;
  };
  for (let row = parsed.startRow; row <= parsed.endRow; row++) {
    const isHeader = opts.headerRow && row === parsed.startRow;
    const isTotal = opts.totalRow && row === parsed.endRow && !isHeader;
    const dataIndex = row - parsed.startRow - (opts.headerRow ? 1 : 0);
    for (let col = parsed.startColumn; col <= parsed.endColumn; col++) {
      const colIndex = col - parsed.startColumn;
      const patch: SheetFormatPatch = {};
      if (isHeader) {
        patch.fillColor = style.headerFill;
        patch.fontColor = style.headerColor;
        patch.bold = true;
        if (style.kind === 'light') {
          patch.border = { preset: 'bottom', style: 'medium', color: style.headerColor };
        }
      } else if (isTotal) {
        patch.bold = true;
        patch.fillColor = style.totalFill ?? style.bandFill;
        patch.border = { preset: 'top', style: 'medium', color: style.headerFill };
      } else {
        const banded =
          (opts.bandedRows && dataIndex % 2 === 1) || (opts.bandedColumns && colIndex % 2 === 1);
        patch.fillColor = banded ? style.bandFill : '#ffffff';
        if (
          (opts.firstColumn && col === parsed.startColumn) ||
          (opts.lastColumn && col === parsed.endColumn)
        ) {
          patch.bold = true;
        }
      }
      apply(row, col, patch);
    }
  }
  if (opts.filterButtons && opts.headerRow) {
    const sheet = options.sheetName
      ? Object.values(next.sheets).find((s) => s.name === options.sheetName)
      : next.sheets[next.sheetOrder[0] as string];
    if (!sheet) throw new Error(`Sheet not found: ${options.sheetName ?? '(first)'}`);
    sheet.autoFilter = { range: { ...parsed }, criteria: sheet.autoFilter?.criteria ?? [] };
  }
  return { workbook: next, formatted, styleName: style.name };
}

export function upsertTableStyle(
  workbook: SheetWorkbook,
  options: SheetTableStyle,
): { workbook: SheetWorkbook; style: SheetTableStyle } {
  const name = options.name.trim();
  if (!name) throw new Error('Table style name is required');
  if (BUILTIN_TABLE_STYLES.some((s) => sameName(s.name, name))) {
    throw new Error(`Built-in table style cannot be redefined: ${name}`);
  }
  const next = clone(workbook);
  const entry: SheetTableStyle = { ...options, name };
  const index = next.tableStyles.findIndex((c) => sameName(c.name, name));
  if (index >= 0) next.tableStyles[index] = entry;
  else next.tableStyles.push(entry);
  return { workbook: next, style: entry };
}

export function deleteTableStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const index = next.tableStyles.findIndex((c) => sameName(c.name, options.name));
  if (index < 0) {
    if (BUILTIN_TABLE_STYLES.some((s) => sameName(s.name, options.name))) {
      throw new Error(`Built-in table style cannot be deleted: ${options.name}`);
    }
    throw new Error(`Table style not found: ${options.name}`);
  }
  const [removed] = next.tableStyles.splice(index, 1);
  return { workbook: next, deleted: removed?.name ?? options.name };
}
