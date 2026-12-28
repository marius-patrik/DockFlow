import { parseA1Range } from './sheet-a1-range';
import { SHEET_BUILT_IN_CELL_STYLES } from './sheet-cell-style-catalogue';
import { applyCellFormatToCells, type SheetFormatPatch } from './sheet-format';
import type {
  SheetCellStyle,
  SheetCellStyleFormat,
  SheetWorkbook,
  SheetWorksheet,
} from './sheet-model';

/**
 * Home Styles cell-style engine (docs/plans/sheet-cell-styles.md).
 * Pure over SheetWorkbook; procedures run it server-side. Apply
 * materialises direct formatting via slice 11 and records the
 * assignment; modify re-materialises; delete keeps direct formatting.
 * Definitions materialise into workbook.cellStyles on first use and
 * assignments are workbook-level "row,col" -> style name maps.
 * `format` and the slice-12 `patch` record mirror each other on write
 * so both style engines see the same definition.
 */

export type { SheetCellStyle };

const MAX_STYLE_CELLS = 262_144;

export function normalizeCellStyleName(name: string): string {
  const trimmed = name.trim();
  if (!isValidCellStyleName(trimmed)) {
    throw new Error(`Invalid cell style name: ${name}`);
  }
  return trimmed;
}

/** Excel cell-style name rules: trimmed, no `[]:*?/\` or controls. */
export function isValidCellStyleName(name: string): boolean {
  const trimmed = name.trim();
  return (
    trimmed.length >= 1 &&
    trimmed.length <= 255 &&
    trimmed === name &&
    !/[[\]:*?/\\]/.test(name) &&
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting controls is the point
    !/[\u0000-\u001f\u007f]/.test(name)
  );
}

function assertValidName(name: string): string {
  const trimmed = name.trim();
  if (!isValidCellStyleName(trimmed)) throw new Error(`Invalid cell style name: ${name}`);
  return trimmed;
}

/** Keep `format` and the slice-12 `patch` record in sync (mutates). */
function mirrorPatch(style: SheetCellStyle): SheetCellStyle {
  style.format ??= structuredClone(style.patch ?? {}) as SheetCellStyleFormat;
  style.patch = structuredClone(style.format);
  return style;
}

const MAX_CELL_STYLES = 512;

function tint(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

function builtin(
  name: string,
  category: string,
  format: SheetCellStyleFormat,
  protection?: SheetCellStyle['protection'],
): SheetCellStyle {
  return { name, builtIn: true, category, format, patch: structuredClone(format), protection };
}

/**
 * Built-in catalogue: the slice-15 list (incl. Output and the
 * `AccentN NN%` themed names) unioned with the catalogue module's
 * entries (Comma [0], Currency [0], Hyperlink, `NN% - AccentN`);
 * shared names take the catalogue module's definition.
 */
export function builtinCellStyles(): SheetCellStyle[] {
  const styles: SheetCellStyle[] = [
    builtin('Normal', 'goodBadNeutral', { fontFamily: 'Calibri', fontSize: 11 }),
    builtin('Good', 'goodBadNeutral', { fontColor: '#006100', fillColor: '#c6efce' }),
    builtin('Bad', 'goodBadNeutral', { fontColor: '#9c0006', fillColor: '#ffc7ce' }),
    builtin('Neutral', 'goodBadNeutral', { fontColor: '#9c5700', fillColor: '#ffeb9c' }),
    builtin('Input', 'dataModel', {
      fontColor: '#3f3f76',
      fillColor: '#ffcc99',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Calculation', 'dataModel', {
      bold: true,
      fontColor: '#fa7d00',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Check Cell', 'dataModel', {
      bold: true,
      fontColor: '#ffffff',
      fillColor: '#a5a5a5',
      border: { preset: 'all', style: 'double', color: '#3f3f3f' },
    }),
    builtin('Linked Cell', 'dataModel', {
      fontColor: '#fa7d00',
      underline: 'single',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Explanatory Text', 'dataModel', { italic: true, fontColor: '#7f7f7f' }),
    builtin('Note', 'dataModel', {
      fillColor: '#ffffcc',
      border: { preset: 'all', style: 'thin', color: '#bfbfbf' },
    }),
    builtin('Output', 'dataModel', {
      bold: true,
      fontColor: '#3f3f3f',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Warning Text', 'dataModel', { fontColor: '#ff0000' }),
    builtin('Heading 1', 'titlesHeadings', {
      fontSize: 15,
      bold: true,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'medium', color: '#4472c4' },
    }),
    builtin('Heading 2', 'titlesHeadings', {
      fontSize: 13,
      bold: true,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'thin', color: '#b4c6e7' },
    }),
    builtin('Heading 3', 'titlesHeadings', { fontSize: 11, bold: true, fontColor: '#44546a' }),
    builtin('Heading 4', 'titlesHeadings', { fontSize: 11, italic: true, fontColor: '#44546a' }),
    builtin('Title', 'titlesHeadings', { fontSize: 18, fontColor: '#44546a' }),
    builtin('Total', 'titlesHeadings', {
      bold: true,
      border: { edges: { top: true, bottom: true }, style: 'thin', color: '#44546a' },
    }),
    builtin('Currency', 'numberFormat', { numberFormat: 'currency' }),
    builtin('Percent', 'numberFormat', { numberFormat: 'percent0' }),
    builtin('Comma', 'numberFormat', { numberFormat: 'comma' }),
  ];
  ACCENTS.forEach((accent, index) => {
    const label = `Accent${index + 1}`;
    styles.push(builtin(label, 'themed', { bold: true, fontColor: '#ffffff', fillColor: accent }));
    for (const percent of [20, 40, 60]) {
      styles.push(
        builtin(`${label} ${percent}%`, 'themed', {
          fontColor: '#262626',
          fillColor: tint(accent, 1 - percent / 100),
        }),
      );
    }
  });
  const byName = new Map(styles.map((style) => [style.name.toLowerCase(), style]));
  for (const entry of SHEET_BUILT_IN_CELL_STYLES) {
    const existing = byName.get(entry.name.toLowerCase());
    const copy = mirrorPatch(structuredClone(entry));
    if (existing) styles[styles.indexOf(existing)] = copy;
    else styles.push(copy);
  }
  return styles;
}

/** Gallery list: built-ins (minus tombstones, overridden by materialised defs) + customs. */
export function listCellStyles(workbook: SheetWorkbook): SheetCellStyle[] {
  const materialised = new Map(workbook.cellStyles.map((s) => [s.name.toLowerCase(), s]));
  const tombstoned = new Set(workbook.deletedBuiltInCellStyles.map((n) => n.toLowerCase()));
  const out: SheetCellStyle[] = [];
  for (const style of builtinCellStyles()) {
    const override = materialised.get(style.name.toLowerCase());
    if (override) {
      out.push(mirrorPatch(structuredClone(override)));
      materialised.delete(style.name.toLowerCase());
    } else if (!tombstoned.has(style.name.toLowerCase())) {
      out.push(style);
    }
  }
  for (const style of workbook.cellStyles) {
    if (materialised.has(style.name.toLowerCase())) out.push(mirrorPatch(structuredClone(style)));
  }
  return out;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function builtInStyle(name: string): SheetCellStyle | undefined {
  return builtinCellStyles().find((style) => sameName(style.name, name));
}

function isDeletedBuiltIn(workbook: SheetWorkbook, name: string): boolean {
  return workbook.deletedBuiltInCellStyles.some((deleted) => sameName(deleted, name));
}

/** Definition visible in this workbook: materialised def, else built-in. */
export function findCellStyle(workbook: SheetWorkbook, name: string): SheetCellStyle | undefined {
  const defined = workbook.cellStyles.find((style) => sameName(style.name, name));
  if (defined) return defined;
  if (isDeletedBuiltIn(workbook, name)) return undefined;
  return builtInStyle(name);
}

function assignedCount(workbook: SheetWorkbook, name: string): number {
  let count = 0;
  for (const cells of Object.values(workbook.cellStyleAssignments)) {
    for (const assigned of Object.values(cells)) if (sameName(assigned, name)) count++;
  }
  return count;
}

export function cellStyleCatalogue(workbook?: SheetWorkbook) {
  const styles: (SheetCellStyle & { assigned: number })[] = [];
  const seen = new Set<string>();
  for (const builtIn of builtinCellStyles()) {
    if (workbook && isDeletedBuiltIn(workbook, builtIn.name)) continue;
    const defined = workbook?.cellStyles.find((style) => sameName(style.name, builtIn.name));
    const style = defined ?? builtIn;
    seen.add(style.name.toLowerCase());
    styles.push({
      ...mirrorPatch(structuredClone(style)),
      assigned: workbook ? assignedCount(workbook, style.name) : 0,
    });
  }
  for (const defined of workbook?.cellStyles ?? []) {
    if (seen.has(defined.name.toLowerCase())) continue;
    seen.add(defined.name.toLowerCase());
    styles.push({
      ...mirrorPatch(structuredClone(defined)),
      assigned: assignedCount(workbook as SheetWorkbook, defined.name),
    });
  }
  return { styles };
}

function findSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}

/** Materialise a built-in definition into the workbook (clone in place). */
function materialise(workbook: SheetWorkbook, name: string): SheetCellStyle {
  const existing = workbook.cellStyles.find((style) => sameName(style.name, name));
  if (existing) return existing;
  const builtIn = builtInStyle(name);
  if (!builtIn || isDeletedBuiltIn(workbook, name)) {
    throw new Error(`Cell style not found: ${name}`);
  }
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  }
  const copy = mirrorPatch(structuredClone(builtIn));
  workbook.cellStyles.push(copy);
  return copy;
}

function reapplyStyle(workbook: SheetWorkbook, style: SheetCellStyle): SheetWorkbook {
  let next = workbook;
  let reapplied = 0;
  for (const [sheetId, cells] of Object.entries(next.cellStyleAssignments)) {
    const sheet = next.sheets[sheetId];
    if (!sheet) continue;
    const targets: [number, number][] = [];
    for (const [key, assigned] of Object.entries(cells)) {
      if (!sameName(assigned, style.name)) continue;
      const [row, column] = key.split(',').map(Number) as [number, number];
      targets.push([row, column]);
    }
    if (!targets.length) continue;
    const result = applyCellFormatToCells(next, {
      sheetName: sheet.name,
      cells: targets,
      format: (style.format ?? style.patch ?? {}) as SheetFormatPatch,
    });
    next = result.workbook;
    reapplied += result.formatted;
  }
  void reapplied;
  return next;
}

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; styleName: string },
): { workbook: SheetWorkbook; applied: number } {
  const styleName = normalizeCellStyleName(options.styleName);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  let next = structuredClone(workbook);
  const style = materialise(next, styleName);
  const sheet = findSheet(next, options.sheetName);
  // Whole row/column ranges clamp to the used extent (slice 11 rule).
  let { endRow, endColumn } = parsed;
  const area = (endRow - parsed.startRow + 1) * (endColumn - parsed.startColumn + 1);
  if (area > 100_000) {
    let maxRow = parsed.startRow;
    let maxColumn = parsed.startColumn;
    for (const [rowKey, row] of Object.entries(sheet.cellData)) {
      maxRow = Math.max(maxRow, Number(rowKey));
      for (const columnKey of Object.keys(row)) {
        maxColumn = Math.max(maxColumn, Number(columnKey));
      }
    }
    endRow = Math.min(endRow, maxRow);
    endColumn = Math.min(endColumn, maxColumn);
  }
  const cells: [number, number][] = [];
  for (let row = parsed.startRow; row <= endRow; row++) {
    for (let column = parsed.startColumn; column <= endColumn; column++) {
      cells.push([row, column]);
    }
  }
  if (cells.length > MAX_STYLE_CELLS) {
    throw new Error(`Range too large for a cell style: ${cells.length} cells`);
  }
  const result = applyCellFormatToCells(next, {
    sheetName: sheet.name,
    cells,
    // Normal clears direct formatting first (Excel semantics).
    format: (sameName(style.name, 'Normal')
      ? { clearFormats: true }
      : (style.format ?? style.patch ?? {})) as SheetFormatPatch,
  });
  next = result.workbook;
  // Normal clears the assignment (Excel: cells return to Normal).
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (const [row, column] of cells) {
    const key = `${row},${column}`;
    if (sameName(style.name, 'Normal')) delete assignments[key];
    else assignments[key] = style.name;
  }
  if (!Object.keys(assignments).length) delete next.cellStyleAssignments[sheet.id];
  return { workbook: next, applied: result.formatted };
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    format?: SheetCellStyleFormat;
    protection?: { locked?: boolean; hidden?: boolean };
    sourceName?: string;
    category?: string;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle; created: boolean; reapplied: number } {
  const name = normalizeCellStyleName(options.name);
  const created = !findCellStyle(workbook, name);
  let next = structuredClone(workbook);
  if (options.sourceName) {
    // Duplicate: source must exist, target name must be free.
    const source = findCellStyle(next, normalizeCellStyleName(options.sourceName));
    if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
    if (findCellStyle(next, name)) throw new Error(`Cell style already exists: ${name}`);
    const copy: SheetCellStyle = mirrorPatch({
      name,
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? source.format ?? source.patch ?? {}),
      patch: {},
    });
    const protection = options.protection ?? source.protection;
    if (protection) copy.protection = structuredClone(protection);
    next.cellStyles.push(copy);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: structuredClone(copy), created: true, reapplied: 0 };
  }
  const existing = next.cellStyles.find((style) => sameName(style.name, name));
  const style =
    existing ??
    (builtInStyle(name) && !isDeletedBuiltIn(next, name) ? materialise(next, name) : undefined);
  if (!style) {
    const createdStyle: SheetCellStyle = mirrorPatch({
      name,
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? {}),
      patch: {},
    });
    if (options.protection) createdStyle.protection = structuredClone(options.protection);
    next.cellStyles.push(createdStyle);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: structuredClone(createdStyle), created: true, reapplied: 0 };
  }
  if (options.format) style.format = structuredClone(options.format);
  if (options.category) style.category = options.category;
  if (options.protection) style.protection = structuredClone(options.protection);
  mirrorPatch(style);
  const before = assignedCount(next, style.name);
  next = reapplyStyle(next, style);
  const saved = next.cellStyles.find((s) => sameName(s.name, style.name)) as SheetCellStyle;
  return { workbook: next, style: structuredClone(saved), created, reapplied: before };
}

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; unassigned: number } {
  const name = normalizeCellStyleName(options.name);
  if (sameName(name, 'Normal')) throw new Error('The Normal style cannot be deleted');
  if (!findCellStyle(workbook, name)) throw new Error(`Cell style not found: ${name}`);
  const next = structuredClone(workbook);
  next.cellStyles = next.cellStyles.filter((style) => !sameName(style.name, name));
  if (builtInStyle(name) && !isDeletedBuiltIn(next, name)) {
    next.deletedBuiltInCellStyles.push(builtInStyle(name)?.name ?? name);
  }
  let unassigned = 0;
  for (const [sheetId, cells] of Object.entries(next.cellStyleAssignments)) {
    for (const [key, assigned] of Object.entries(cells)) {
      if (sameName(assigned, name)) {
        delete cells[key];
        unassigned++;
      }
    }
    if (!Object.keys(cells).length) delete next.cellStyleAssignments[sheetId];
  }
  // Cells keep their direct formatting (Excel behaviour).
  return { workbook: next, unassigned };
}

function uniquifiedName(workbook: SheetWorkbook, base: string): string {
  const taken = new Set(listCellStyles(workbook).map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export function duplicateCellStyle(
  workbook: SheetWorkbook,
  options: { sourceName: string; name?: string },
): { workbook: SheetWorkbook; name: string; style: SheetCellStyle } {
  const source = findCellStyle(workbook, options.sourceName.trim());
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? assertValidName(options.name) : `${source.name} Copy`;
  const next = structuredClone(workbook);
  const name = uniquifiedName(next, base);
  const copy: SheetCellStyle = mirrorPatch({
    name,
    category: source.category ?? 'custom',
    format: structuredClone(source.format ?? source.patch ?? {}),
    patch: {},
    protection: structuredClone(source.protection),
  });
  next.cellStyles.push(copy);
  next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, name),
  );
  return { workbook: next, name, style: structuredClone(copy) };
}

const UNDERLINE_BY_CODE: Record<number, SheetCellStyleFormat['underline']> = {
  10: 'double',
  12: 'single',
  18: 'singleAccounting',
  19: 'doubleAccounting',
};
const BORDER_STYLE_BY_CODE: Record<number, NonNullable<SheetCellStyleFormat['border']>['style']> = {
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
const HORIZONTAL_BY_CODE: Record<number, SheetCellStyleFormat['horizontal']> = {
  1: 'left',
  2: 'center',
  3: 'right',
  4: 'justify',
  6: 'distributed',
};
const VERTICAL_BY_CODE: Record<number, SheetCellStyleFormat['vertical']> = {
  1: 'top',
  2: 'middle',
  3: 'bottom',
};

/** Inverse of slice 11's style encoding, for new-from-selection. */
export function cellStyleFormatFromCellStyle(style: Record<string, unknown>): SheetCellStyleFormat {
  const format: SheetCellStyleFormat = {};
  if (typeof style.ff === 'string') format.fontFamily = style.ff;
  if (typeof style.fs === 'number') format.fontSize = style.fs;
  if (style.bl) format.bold = true;
  if (style.it) format.italic = true;
  const ul = style.ul as { s?: number; t?: number } | undefined;
  if (ul?.s) format.underline = UNDERLINE_BY_CODE[ul.t ?? 12] ?? 'single';
  const st = style.st as { s?: number } | undefined;
  if (st?.s) format.strikethrough = true;
  if (style.va === 3) format.baseline = 'superscript';
  if (style.va === 2) format.baseline = 'subscript';
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) format.fontColor = cl.rgb;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) format.fillColor = bg.rgb;
  const bd = style.bd as Record<string, { s?: number; cl?: { rgb?: string } }> | undefined;
  if (bd && Object.keys(bd).length) {
    const edgeNames = new Map<
      string,
      'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp'
    >([
      ['t', 'top'],
      ['r', 'right'],
      ['b', 'bottom'],
      ['l', 'left'],
      ['tl_br', 'diagonalDown'],
      ['bl_tr', 'diagonalUp'],
    ]);
    const edges: NonNullable<SheetCellStyleFormat['border']>['edges'] = {};
    let first: { s?: number; cl?: { rgb?: string } } | undefined;
    for (const [key, edge] of Object.entries(bd)) {
      const name = edgeNames.get(key);
      if (!name || !edge?.s) continue;
      edges[name] = true;
      first ??= edge;
    }
    if (first) {
      format.border = {
        edges,
        style: BORDER_STYLE_BY_CODE[first.s ?? 1] ?? 'thin',
        ...(first.cl?.rgb ? { color: first.cl.rgb } : {}),
      };
    }
  }
  if (typeof style.dockflowHorizontal === 'string') {
    format.horizontal = style.dockflowHorizontal as SheetCellStyleFormat['horizontal'];
  } else if (typeof style.ht === 'number' && HORIZONTAL_BY_CODE[style.ht]) {
    format.horizontal = HORIZONTAL_BY_CODE[style.ht];
  }
  if (typeof style.dockflowVertical === 'string') {
    format.vertical = style.dockflowVertical as SheetCellStyleFormat['vertical'];
  } else if (typeof style.vt === 'number' && VERTICAL_BY_CODE[style.vt]) {
    format.vertical = VERTICAL_BY_CODE[style.vt];
  }
  if (style.tb === 3) format.wrap = true;
  if (style.stf) format.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') format.indent = style.dockflowIndent;
  const tr = style.tr as { a?: number; v?: number } | undefined;
  if (tr?.v) format.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) format.orientation = tr.a;
  if (style.td === 2) format.textDirection = 'rtl';
  if (style.td === 1) format.textDirection = 'ltr';
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) format.numberFormat = n.pattern;
  return format;
}

export function cellStyleFromSelection(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string;
    range: string;
    name: string;
    protection?: { locked?: boolean; hidden?: boolean };
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = normalizeCellStyleName(options.name);
  if (findCellStyle(workbook, name)) throw new Error(`Cell style already exists: ${name}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const sheet = findSheet(workbook, options.sheetName);
  const cell = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  const raw =
    typeof cell?.s === 'string'
      ? (workbook.styles[cell.s] as Record<string, unknown> | undefined)
      : cell?.s;
  const style: SheetCellStyle = mirrorPatch({
    name,
    category: 'custom',
    format: cellStyleFormatFromCellStyle(raw ?? {}),
    patch: {},
    protection: options.protection ?? { locked: true },
  });
  const next = structuredClone(workbook);
  next.cellStyles.push(structuredClone(style));
  // The new style is assigned to the selection it was captured from.
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (let row = parsed.startRow; row <= parsed.endRow; row++) {
    for (let column = parsed.startColumn; column <= parsed.endColumn; column++) {
      assignments[`${row},${column}`] = style.name;
    }
  }
  next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, name),
  );
  return { workbook: next, style };
}

export type MergeCellStylesConflict = 'skip' | 'overwrite' | 'rename';

export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: {
    source?: SheetWorkbook;
    sourceWorkbook?: SheetWorkbook;
    onConflict?: MergeCellStylesConflict;
  },
): {
  workbook: SheetWorkbook;
  outcomes: {
    name: string;
    action: 'added' | 'skipped' | 'overwritten' | 'renamed';
    finalName?: string;
  }[];
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
} {
  const onConflict = options.onConflict ?? 'skip';
  const source = options.source ?? options.sourceWorkbook;
  if (!source) throw new Error('mergeCellStyles requires a source workbook');
  let next = structuredClone(workbook);
  // Source definitions plus built-ins its assignments reference.
  const incoming: SheetCellStyle[] = structuredClone(source.cellStyles).map(mirrorPatch);
  const incomingNames = new Set(incoming.map((style) => style.name.toLowerCase()));
  for (const cells of Object.values(source.cellStyleAssignments)) {
    for (const assigned of Object.values(cells)) {
      if (incomingNames.has(assigned.toLowerCase())) continue;
      const builtIn = builtInStyle(assigned);
      if (builtIn) {
        incoming.push(structuredClone(builtIn));
        incomingNames.add(assigned.toLowerCase());
      }
    }
  }
  const outcomes: {
    name: string;
    action: 'added' | 'skipped' | 'overwritten' | 'renamed';
    finalName?: string;
  }[] = [];
  for (const style of incoming) {
    const conflict = findCellStyle(next, style.name);
    if (!conflict) {
      next.cellStyles.push(structuredClone(style));
      next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
        (deleted) => !sameName(deleted, style.name),
      );
      outcomes.push({ name: style.name, action: 'added' });
      continue;
    }
    if (onConflict === 'skip') {
      outcomes.push({ name: style.name, action: 'skipped' });
      continue;
    }
    if (onConflict === 'overwrite') {
      const existing = next.cellStyles.find((s) => sameName(s.name, style.name));
      if (existing) {
        existing.format = structuredClone(style.format ?? style.patch ?? {});
        mirrorPatch(existing);
        if (style.protection) existing.protection = structuredClone(style.protection);
        else delete existing.protection;
      } else {
        next.cellStyles.push(structuredClone(style));
      }
      const saved = next.cellStyles.find((s) => sameName(s.name, style.name)) as SheetCellStyle;
      next = reapplyStyle(next, saved);
      outcomes.push({ name: style.name, action: 'overwritten' });
      continue;
    }
    let suffix = 2;
    let finalName = `${style.name} ${suffix}`;
    while (findCellStyle(next, finalName)) {
      suffix++;
      finalName = `${style.name} ${suffix}`;
    }
    next.cellStyles.push({ ...structuredClone(style), name: finalName, builtIn: undefined });
    outcomes.push({ name: style.name, action: 'renamed', finalName });
  }
  return {
    workbook: next,
    outcomes,
    added: outcomes.filter((o) => o.action === 'added').map((o) => o.name),
    skipped: outcomes.filter((o) => o.action === 'skipped').map((o) => o.name),
    overwritten: outcomes.filter((o) => o.action === 'overwritten').map((o) => o.name),
    renamed: outcomes
      .filter((o) => o.action === 'renamed')
      .map((o) => ({ from: o.name, to: o.finalName ?? o.name })),
  };
}
