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
 */

const MAX_STYLE_CELLS = 262_144;

export function normalizeCellStyleName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 255) {
    throw new Error(`Invalid cell style name: ${name}`);
  }
  return trimmed;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function builtInStyle(name: string): SheetCellStyle | undefined {
  return SHEET_BUILT_IN_CELL_STYLES.find((style) => sameName(style.name, name));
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
  for (const builtIn of SHEET_BUILT_IN_CELL_STYLES) {
    if (workbook && isDeletedBuiltIn(workbook, builtIn.name)) continue;
    const defined = workbook?.cellStyles.find((style) => sameName(style.name, builtIn.name));
    const style = defined ?? builtIn;
    seen.add(style.name.toLowerCase());
    styles.push({
      ...structuredClone(style),
      assigned: workbook ? assignedCount(workbook, style.name) : 0,
    });
  }
  for (const defined of workbook?.cellStyles ?? []) {
    if (seen.has(defined.name.toLowerCase())) continue;
    seen.add(defined.name.toLowerCase());
    styles.push({
      ...structuredClone(defined),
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
  const copy = structuredClone(builtIn);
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
      format: style.format as SheetFormatPatch,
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
    format: style.format as SheetFormatPatch,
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
  },
): { workbook: SheetWorkbook; style: SheetCellStyle; reapplied: number } {
  const name = normalizeCellStyleName(options.name);
  let next = structuredClone(workbook);
  if (options.sourceName) {
    // Duplicate: source must exist, target name must be free.
    const source = findCellStyle(next, normalizeCellStyleName(options.sourceName));
    if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
    if (findCellStyle(next, name)) throw new Error(`Cell style already exists: ${name}`);
    const copy: SheetCellStyle = {
      name,
      category: 'custom',
      format: structuredClone(options.format ?? source.format),
    };
    const protection = options.protection ?? source.protection;
    if (protection) copy.protection = structuredClone(protection);
    next.cellStyles.push(copy);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: structuredClone(copy), reapplied: 0 };
  }
  const existing = next.cellStyles.find((style) => sameName(style.name, name));
  const style =
    existing ??
    (builtInStyle(name) && !isDeletedBuiltIn(next, name) ? materialise(next, name) : undefined);
  if (!style) {
    const created: SheetCellStyle = {
      name,
      category: 'custom',
      format: structuredClone(options.format ?? {}),
    };
    if (options.protection) created.protection = structuredClone(options.protection);
    next.cellStyles.push(created);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: structuredClone(created), reapplied: 0 };
  }
  if (options.format) style.format = structuredClone(options.format);
  if (options.protection) style.protection = structuredClone(options.protection);
  const before = assignedCount(next, style.name);
  next = reapplyStyle(next, style);
  const saved = next.cellStyles.find((s) => sameName(s.name, style.name)) as SheetCellStyle;
  return { workbook: next, style: structuredClone(saved), reapplied: before };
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
    const edgeNames = new Map<string, 'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp'>([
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
  const style: SheetCellStyle = {
    name,
    category: 'custom',
    format: cellStyleFormatFromCellStyle(raw ?? {}),
    protection: options.protection ?? { locked: true },
  };
  const next = structuredClone(workbook);
  next.cellStyles.push(structuredClone(style));
  next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, name),
  );
  return { workbook: next, style };
}

export type MergeCellStylesConflict = 'skip' | 'overwrite' | 'rename';

export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: { source: SheetWorkbook; onConflict?: MergeCellStylesConflict },
): {
  workbook: SheetWorkbook;
  outcomes: {
    name: string;
    action: 'added' | 'skipped' | 'overwritten' | 'renamed';
    finalName?: string;
  }[];
} {
  const onConflict = options.onConflict ?? 'skip';
  let next = structuredClone(workbook);
  // Source definitions plus built-ins its assignments reference.
  const incoming: SheetCellStyle[] = structuredClone(options.source.cellStyles);
  const incomingNames = new Set(incoming.map((style) => style.name.toLowerCase()));
  for (const cells of Object.values(options.source.cellStyleAssignments)) {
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
        existing.format = structuredClone(style.format);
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
  return { workbook: next, outcomes };
}
import {
  applyCellFormat,
  patchCellStyleObject,
  resolveCellStyle,
  type SheetBorderStyle,
  type SheetFormatPatch,
  type SheetUnderline,
} from './sheet-format';
import type { SheetCellStyle, SheetWorkbook } from './sheet-model';
 * Home Styles cell-style engine (slice 15,
 * docs/plans/sheet-cell-styles.md). Pure over SheetWorkbook: the
 * built-in catalogue lives here as data, definitions materialise
 * into workbook.cellStyles on first use, assignments are
 * workbook-level "row,col" -> style name maps. Applying a style
 * materialises its format patch onto cells via the slice-11 engine;
 * modifying a style re-materialises onto assigned cells; deleting
 * keeps direct formatting (Excel semantics).
export type { SheetCellStyle };
const MAX_CELL_STYLES = 512;
function tint(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
const ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
function builtin(
  name: string,
  category: string,
  format: SheetFormatPatch,
  protection?: SheetCellStyle['protection'],
): SheetCellStyle {
  return { name, builtIn: true, category, format, protection };
export function builtinCellStyles(): SheetCellStyle[] {
  const styles: SheetCellStyle[] = [
    builtin('Normal', 'Good, Bad and Neutral', {
      fontFamily: 'Calibri',
      fontSize: 11,
    }),
    builtin('Good', 'Good, Bad and Neutral', { fontColor: '#006100', fillColor: '#c6efce' }),
    builtin('Bad', 'Good, Bad and Neutral', { fontColor: '#9c0006', fillColor: '#ffc7ce' }),
    builtin('Neutral', 'Good, Bad and Neutral', { fontColor: '#9c5700', fillColor: '#ffeb9c' }),
    builtin('Input', 'Data and Model', {
      fontColor: '#3f3f76',
      fillColor: '#ffcc99',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Calculation', 'Data and Model', {
      bold: true,
      fontColor: '#fa7d00',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Check Cell', 'Data and Model', {
      bold: true,
      fontColor: '#ffffff',
      fillColor: '#a5a5a5',
      border: { preset: 'all', style: 'double', color: '#3f3f3f' },
    }),
    builtin('Linked Cell', 'Data and Model', {
      fontColor: '#fa7d00',
      underline: 'single',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Explanatory Text', 'Data and Model', { italic: true, fontColor: '#7f7f7f' }),
    builtin('Note', 'Data and Model', {
      fillColor: '#ffffcc',
      border: { preset: 'all', style: 'thin', color: '#bfbfbf' },
    }),
    builtin('Output', 'Data and Model', {
      bold: true,
      fontColor: '#3f3f3f',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    }),
    builtin('Warning Text', 'Data and Model', { fontColor: '#ff0000' }),
    builtin('Heading 1', 'Titles and Headings', {
      fontSize: 15,
      bold: true,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'medium', color: '#4472c4' },
    }),
    builtin('Heading 2', 'Titles and Headings', {
      fontSize: 13,
      bold: true,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'thin', color: '#b4c6e7' },
    }),
    builtin('Heading 3', 'Titles and Headings', {
      fontSize: 11,
      bold: true,
      fontColor: '#44546a',
    }),
    builtin('Heading 4', 'Titles and Headings', {
      fontSize: 11,
      italic: true,
      fontColor: '#44546a',
    }),
    builtin('Title', 'Titles and Headings', { fontSize: 18, fontColor: '#44546a' }),
    builtin('Total', 'Titles and Headings', {
      bold: true,
      border: {
        edges: { top: true, bottom: true },
        style: 'thin',
        color: '#44546a',
      },
    }),
    builtin('Currency', 'Number Format', { numberFormat: 'currency' }),
    builtin('Percent', 'Number Format', { numberFormat: 'percent0' }),
    builtin('Comma', 'Number Format', { numberFormat: 'comma' }),
  ];
  ACCENTS.forEach((accent, index) => {
    const label = `Accent${index + 1}`;
    styles.push(
      builtin(label, 'Themed Cell Styles', { bold: true, fontColor: '#ffffff', fillColor: accent }),
    for (const percent of [20, 40, 60]) {
      styles.push(
        builtin(`${label} ${percent}%`, 'Themed Cell Styles', {
          fontColor: '#262626',
          fillColor: tint(accent, 1 - percent / 100),
        }),
  return styles;
/** Excel cell-style name rules: trimmed, no `[]:*?/\` or controls. */
export function isValidCellStyleName(name: string): boolean {
  return (
    trimmed.length >= 1 &&
    trimmed.length <= 255 &&
    trimmed === name &&
    !/[[\]:*?/\\]/.test(name) &&
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting controls is the point
    !/[\u0000-\u001f\u007f]/.test(name)
function assertValidName(name: string): string {
  if (!isValidCellStyleName(trimmed)) throw new Error(`Invalid cell style name: ${name}`);
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Gallery list: built-ins (minus tombstones, overridden by materialised defs) + customs. */
export function listCellStyles(workbook: SheetWorkbook): SheetCellStyle[] {
  const materialised = new Map(workbook.cellStyles.map((s) => [s.name.toLowerCase(), s]));
  const tombstoned = new Set(workbook.deletedBuiltInCellStyles.map((n) => n.toLowerCase()));
  const out: SheetCellStyle[] = [];
  for (const style of builtinCellStyles()) {
    const override = materialised.get(style.name.toLowerCase());
    if (override) {
      out.push(structuredClone(override));
      materialised.delete(style.name.toLowerCase());
    } else if (!tombstoned.has(style.name.toLowerCase())) {
      out.push(style);
  for (const style of workbook.cellStyles) {
    if (materialised.has(style.name.toLowerCase())) out.push(structuredClone(style));
  return out;
function findStyle(workbook: SheetWorkbook, name: string): SheetCellStyle | undefined {
  return listCellStyles(workbook).find((s) => sameName(s.name, name));
/** Ensure a definition is materialised in workbook.cellStyles; returns it. */
function materialise(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const existing = workbook.cellStyles.find((s) => sameName(s.name, style.name));
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  const copy = structuredClone(style);
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (n) => !sameName(n, style.name),
function findSheetId(workbook: SheetWorkbook, sheetName?: string): string {
  return sheet.id;
/** Re-materialise a definition onto every assigned cell (mutates the clone). */
function reapplyToAssigned(workbook: SheetWorkbook, style: SheetCellStyle): number {
  for (const [sheetId, assignments] of Object.entries(workbook.cellStyleAssignments)) {
    const sheet = workbook.sheets[sheetId];
    for (const [key, assignedName] of Object.entries(assignments)) {
      if (!sameName(assignedName, style.name)) continue;
      if (!Number.isInteger(row) || !Number.isInteger(column)) continue;
      sheet.cellData[String(row)] ??= {};
      const rowData = sheet.cellData[String(row)] as Record<string, { s?: unknown }>;
      rowData[String(column)] ??= {};
      const cell = rowData[String(column)] as {
        s?: string | Record<string, unknown>;
        v?: unknown;
        f?: string;
      const base = sameName(style.name, 'Normal') ? {} : resolveCellStyle(workbook, cell);
      const next = patchCellStyleObject(base, style.format, row, column);
      if (Object.keys(next).length) cell.s = next;
      else delete cell.s;
      if (cell.v === undefined && !cell.f && !cell.s) delete rowData[String(column)];
      reapplied++;
  return reapplied;
  const style = findStyle(workbook, options.styleName.trim());
  if (!style) throw new Error(`Cell style not found: ${options.styleName}`);
  if (sameName(style.name, 'Normal')) {
    next = applyCellFormat(next, {
      sheetName: options.sheetName,
      range: options.range,
      format: { clearFormats: true },
    }).workbook;
  next = applyCellFormat(next, {
    sheetName: options.sheetName,
    range: options.range,
    format: style.format,
  }).workbook;
  materialise(next, style);
  const sheetId = findSheetId(next, options.sheetName);
  const sheet = next.sheets[sheetId] as NonNullable<SheetWorkbook['sheets'][string]>;
  next.cellStyleAssignments[sheetId] ??= {};
  const assignments = next.cellStyleAssignments[sheetId] as Record<string, string>;
  let applied = 0;
  for (const [rowKey, rowData] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    if (row < parsed.startRow || row > parsed.endRow) continue;
    for (const columnKey of Object.keys(rowData)) {
      const column = Number(columnKey);
      if (column < parsed.startColumn || column > parsed.endColumn) continue;
      assignments[`${row},${column}`] = style.name;
      applied++;
  return { workbook: next, applied };
    format: SheetFormatPatch;
    protection?: SheetCellStyle['protection'];
    category?: string;
): { workbook: SheetWorkbook; created: boolean; reapplied: number } {
  const name = assertValidName(options.name);
  const existing = findStyle(next, name);
  const definition: SheetCellStyle = {
    name: existing?.name ?? name,
    builtIn: existing?.builtIn,
    category: options.category ?? existing?.category ?? 'Custom',
    format: structuredClone(options.format),
    protection: options.protection ?? existing?.protection,
  const stored = materialise(next, definition);
  stored.format = definition.format;
  stored.protection = definition.protection;
  stored.category = definition.category;
  const reapplied = reapplyToAssigned(next, stored);
  return { workbook: next, created: !existing, reapplied };
function uniquifiedName(workbook: SheetWorkbook, base: string): string {
  const taken = new Set(listCellStyles(workbook).map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
export function duplicateCellStyle(
  options: { sourceName: string; name?: string },
): { workbook: SheetWorkbook; name: string } {
  const source = findStyle(workbook, options.sourceName.trim());
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? assertValidName(options.name) : `${source.name} Copy`;
  const name = uniquifiedName(next, base);
  materialise(next, {
    category: source.category ?? 'Custom',
    format: structuredClone(source.format),
    protection: structuredClone(source.protection),
  return { workbook: next, name };
  const style = findStyle(workbook, options.name.trim());
  if (!style) throw new Error(`Cell style not found: ${options.name}`);
  if (sameName(style.name, 'Normal')) throw new Error('The Normal cell style cannot be deleted');
  next.cellStyles = next.cellStyles.filter((s) => !sameName(s.name, style.name));
  if (style.builtIn && !next.deletedBuiltInCellStyles.some((n) => sameName(n, style.name))) {
    next.deletedBuiltInCellStyles.push(style.name);
  for (const assignments of Object.values(next.cellStyleAssignments)) {
    for (const [key, assignedName] of Object.entries(assignments)) {
      if (sameName(assignedName, style.name)) {
        delete assignments[key];
const UNDERLINE_BY_CODE: Record<number, SheetUnderline> = {
const BORDER_BY_CODE: Record<number, SheetBorderStyle> = {
/** Inverse of the slice-11 style encoding, for new-style-from-selection. */
function formatPatchFromStyleObject(style: Record<string, unknown>): SheetFormatPatch {
  const patch: SheetFormatPatch = {};
  if (typeof style.ff === 'string') patch.fontFamily = style.ff;
  if (typeof style.fs === 'number') patch.fontSize = style.fs;
  if (style.bl !== undefined) patch.bold = Boolean(style.bl);
  if (style.it !== undefined) patch.italic = Boolean(style.it);
  if (ul?.s) patch.underline = UNDERLINE_BY_CODE[ul.t ?? 12] ?? 'single';
  if (st?.s) patch.strikethrough = true;
  if (style.va === 3) patch.baseline = 'superscript';
  if (style.va === 2) patch.baseline = 'subscript';
  if (cl?.rgb) patch.fontColor = cl.rgb;
  if (bg?.rgb) patch.fillColor = bg.rgb;
    const edges: NonNullable<SheetFormatPatch['border']>['edges'] = {};
    const map = {
      t: 'top',
      r: 'right',
      b: 'bottom',
      l: 'left',
      tl_br: 'diagonalDown',
      bl_tr: 'diagonalUp',
    } as const;
    let borderStyle: SheetBorderStyle | undefined;
    let borderColor: string | undefined;
    for (const [key, name] of Object.entries(map)) {
      const edge = bd[key];
      if (!edge?.s) continue;
      borderStyle ??= BORDER_BY_CODE[edge.s];
      borderColor ??= edge.cl?.rgb;
    if (Object.keys(edges).length) {
      patch.border = { edges, style: borderStyle, color: borderColor };
  const horizontalByCode: Record<number, SheetFormatPatch['horizontal']> = {
    1: 'left',
    2: 'center',
    3: 'right',
    4: 'justify',
    6: 'distributed',
  if (style.dockflowHorizontal === 'fill' || style.dockflowHorizontal === 'centerContinuous') {
    patch.horizontal = style.dockflowHorizontal;
  } else if (typeof style.ht === 'number' && horizontalByCode[style.ht]) {
    patch.horizontal = horizontalByCode[style.ht];
  const verticalByCode: Record<number, SheetFormatPatch['vertical']> = {
    1: 'top',
    2: 'middle',
    3: 'bottom',
  if (style.dockflowVertical === 'justify' || style.dockflowVertical === 'distributed') {
    patch.vertical = style.dockflowVertical;
  } else if (typeof style.vt === 'number' && verticalByCode[style.vt]) {
    patch.vertical = verticalByCode[style.vt];
  if (style.tb === 3) patch.wrap = true;
  if (style.stf) patch.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') patch.indent = style.dockflowIndent;
  if (tr?.v) patch.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) patch.orientation = tr.a;
  if (style.td === 2) patch.textDirection = 'rtl';
  if (style.td === 1) patch.textDirection = 'ltr';
  if (n?.pattern) patch.numberFormat = n.pattern;
  return patch;
    protection?: SheetCellStyle['protection'];
  const name = assertValidName(options.name);
  if (findStyle(workbook, name)) throw new Error(`Cell style already exists: ${name}`);
  const sheetId = findSheetId(next, options.sheetName);
  const sheet = next.sheets[sheetId] as NonNullable<SheetWorkbook['sheets'][string]>;
  const anchor = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
    category: 'Custom',
    format: formatPatchFromStyleObject(resolveCellStyle(next, anchor)),
    protection: options.protection,
  materialise(next, style);
  next.cellStyleAssignments[sheetId] ??= {};
  const assignments = next.cellStyleAssignments[sheetId] as Record<string, string>;
  assignments[`${parsed.startRow},${parsed.startColumn}`] = name;
  for (const [rowKey, rowData] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    if (row < parsed.startRow || row > parsed.endRow) continue;
    for (const columnKey of Object.keys(rowData)) {
      const column = Number(columnKey);
      if (column < parsed.startColumn || column > parsed.endColumn) continue;
      assignments[`${row},${column}`] = name;
  return { workbook: next, style: structuredClone(style) };
    sourceWorkbook: SheetWorkbook;
    onConflict?: 'skip' | 'overwrite' | 'rename';
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
  const added: string[] = [];
  const skipped: string[] = [];
  const overwritten: string[] = [];
  const renamed: { from: string; to: string }[] = [];
  for (const source of options.sourceWorkbook.cellStyles) {
    if (!isValidCellStyleName(source.name)) {
      skipped.push(source.name);
    const existing = findStyle(next, source.name);
    if (!existing) {
      if (next.cellStyles.length >= MAX_CELL_STYLES) {
        skipped.push(source.name);
        continue;
      materialise(next, { ...structuredClone(source), category: source.category ?? 'Custom' });
      added.push(source.name);
      skipped.push(source.name);
    } else if (onConflict === 'rename') {
      const name = uniquifiedName(next, source.name);
      materialise(next, {
        ...structuredClone(source),
        name,
        builtIn: undefined,
        category: source.category ?? 'Custom',
      });
      renamed.push({ from: source.name, to: name });
    } else {
      const stored = materialise(next, {
        ...structuredClone(source),
        name: existing.name,
        builtIn: existing.builtIn,
      });
      stored.format = structuredClone(source.format);
      stored.protection = structuredClone(source.protection);
      stored.category = source.category ?? existing.category;
      reapplyToAssigned(next, stored);
      overwritten.push(existing.name);
  return { workbook: next, added, skipped, overwritten, renamed };
type BorderEdgeName = 'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp';
// Encoded border keys (tl_br/bl_tr are the wire names) -> patch edge names.
const BORDER_EDGE_KEYS: ReadonlyArray<readonly [string, BorderEdgeName]> = [
  ['t', 'top'],
  ['r', 'right'],
  ['b', 'bottom'],
  ['l', 'left'],
  ['tl_br', 'diagonalDown'],
  ['bl_tr', 'diagonalUp'],
];
function borderPatchFromStyleObject(
  style: Record<string, unknown>,
): SheetFormatPatch['border'] | undefined {
  if (!bd || !Object.keys(bd).length) return undefined;
  const edges: Partial<Record<BorderEdgeName, boolean>> = {};
  let borderStyle: SheetBorderStyle | undefined;
  let borderColor: string | undefined;
  for (const [key, name] of BORDER_EDGE_KEYS) {
    const edge = bd[key];
    if (!edge?.s) continue;
    edges[name] = true;
    borderStyle ??= BORDER_BY_CODE[edge.s];
    borderColor ??= edge.cl?.rgb;
  return Object.keys(edges).length ? { edges, style: borderStyle, color: borderColor } : undefined;
function applyAlignmentPatch(style: Record<string, unknown>, patch: SheetFormatPatch): void {
  const border = borderPatchFromStyleObject(style);
  if (border) patch.border = border;
  applyAlignmentPatch(style, patch);
  copy.patch = structuredClone(copy.format ?? {});
      format: (style.format ?? style.patch ?? {}) as SheetFormatPatch,
    format: (style.format ?? style.patch ?? {}) as SheetFormatPatch,
      format: structuredClone(options.format ?? source.format ?? source.patch ?? {}),
    copy.patch = structuredClone(copy.format ?? {});
    created.patch = structuredClone(created.format ?? {});
  if (options.format) {
    style.format = structuredClone(options.format);
    style.patch = structuredClone(options.format);
    const edgeNames = new Map<
      string,
      'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp'
    >([
  style.patch = structuredClone(style.format ?? {});
        existing.format = structuredClone(style.format ?? style.patch ?? {});
        existing.patch = structuredClone(existing.format);
        const copy = structuredClone(style);
        copy.format ??= structuredClone(copy.patch ?? {});
        copy.patch ??= structuredClone(copy.format);
        next.cellStyles.push(copy);
  applyCellFormatToCells,
 * Pure over SheetWorkbook; procedures run it server-side. One engine
 * serves both call shapes that grew up around it: the named-style
 * catalogue with assignment counts (`cellStyleCatalogue`, merge
 * `{ source }` -> `outcomes`) and the gallery list (`builtinCellStyles`
 * / `listCellStyles`, merge `{ sourceWorkbook }` ->
 * added/skipped/overwritten/renamed). Definitions materialise into
 * `workbook.cellStyles` on first use, assignments are workbook-level
 * "row,col" -> style name maps, applying materialises direct
 * formatting via the slice-11 engine, modifying re-materialises onto
 * assigned cells, and deleting keeps direct formatting (Excel
 * semantics). Writers mirror `format` and `patch`; readers take a
 * non-empty `format` and fall back to `patch`, so styles written by
 * the slice-12 engine (sheet-styles) read correctly here.
  if (!isValidCellStyleName(trimmed)) {
const ACCENT_COLORS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
 * The one built-in catalogue: the Excel gallery data in
 * sheet-cell-style-catalogue ('20% - Accent1', Hyperlink, Comma [0],
 * category keys the gallery translates) plus the names only the
 * slice-15 gallery carried ('Accent1 20%' variants, Output), so a
 * style from either surface resolves, previews and applies.
  const styles = structuredClone(SHEET_BUILT_IN_CELL_STYLES);
  styles.push({
    name: 'Output',
    builtIn: true,
    category: 'dataModel',
    format: {
    },
  ACCENT_COLORS.forEach((accent, index) => {
      styles.push({
        name: `Accent${index + 1} ${percent}%`,
        builtIn: true,
        category: 'themed',
        format: { fontColor: '#262626', fillColor: tint(accent, 1 - percent / 100) },
  return builtinCellStyles().find((style) => sameName(style.name, name));
/** Catalogue with per-style assignment counts (named-style procedures). */
  for (const builtIn of builtinCellStyles()) {
      assigned: workbook ? assignedCount(workbook, defined.name) : 0,
/** Effective format: a non-empty `format` wins, else the slice-12 `patch`. */
function styleFormat(style: SheetCellStyle): SheetFormatPatch {
  if (style.format && Object.keys(style.format).length) {
    return structuredClone(style.format) as SheetFormatPatch;
  return structuredClone(style.patch ?? style.format ?? {}) as SheetFormatPatch;
/** Store a definition with `format`/`patch` mirrored; clears any tombstone. */
function storeStyle(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const format = styleFormat(style);
  style.format = format;
  style.patch = structuredClone(format) as Record<string, unknown>;
    (deleted) => !sameName(deleted, style.name),
  return style;
  const copy = storeStyle(workbook, structuredClone(style));
  const format = styleFormat(style);
      const next = patchCellStyleObject(base, format, row, column);
  const visible = findCellStyle(next, styleName);
  if (!visible) throw new Error(`Cell style not found: ${options.styleName}`);
  const style = materialise(next, visible);
  const isNormal = sameName(style.name, 'Normal');
  if (isNormal) {
    // Normal resets the cell first, then its own format applies.
    next = applyCellFormatToCells(next, {
      cells,
    format: styleFormat(style),
  // Normal clears the assignment: no assignment is Normal.
    if (isNormal) delete assignments[key];
    format?: SheetFormatPatch;
): { workbook: SheetWorkbook; style: SheetCellStyle; created: boolean; reapplied: number } {
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? styleFormat(source)),
      ...(protection ? { protection: structuredClone(protection) } : {}),
    const stored = materialise(next, copy);
    return { workbook: next, style: structuredClone(stored), created: true, reapplied: 0 };
  const existing = findCellStyle(next, name);
  const protection = options.protection ?? existing?.protection;
    ...(existing?.builtIn ? { builtIn: true } : {}),
    category: options.category ?? existing?.category ?? 'custom',
    format: structuredClone(options.format ?? (existing ? styleFormat(existing) : {})),
    ...(protection ? { protection: structuredClone(protection) } : {}),
  stored.name = definition.name;
  if (definition.builtIn) stored.builtIn = true;
  else delete stored.builtIn;
  if (definition.protection) stored.protection = definition.protection;
  else delete stored.protection;
  storeStyle(next, stored);
  return {
    workbook: next,
    style: structuredClone(stored),
    created: !existing,
    reapplied,
  const source = findCellStyle(workbook, normalizeCellStyleName(options.sourceName));
  const base = options.name ? normalizeCellStyleName(options.name) : `${source.name} Copy`;
    category: source.category ?? 'custom',
    format: styleFormat(source),
    ...(source.protection ? { protection: structuredClone(source.protection) } : {}),
  const style = findCellStyle(workbook, name);
  if (!style) throw new Error(`Cell style not found: ${name}`);
  const builtIn = builtInStyle(style.name);
  if (builtIn && !isDeletedBuiltIn(next, builtIn.name)) {
    next.deletedBuiltInCellStyles.push(builtIn.name);
      if (sameName(assigned, style.name)) {
const HORIZONTAL_VALUES = [
  'left',
  'center',
  'right',
  'justify',
  'distributed',
  'fill',
  'centerContinuous',
] as const;
const VERTICAL_VALUES = ['top', 'middle', 'bottom', 'justify', 'distributed'] as const;
function borderFormatFromStyleObject(
): SheetCellStyleFormat['border'] | undefined {
  for (const [key, edgeName] of BORDER_EDGE_KEYS) {
    edges[edgeName] = true;
  if (!Object.keys(edges).length) return undefined;
  return {
    edges,
    ...(borderStyle ? { style: borderStyle } : {}),
    ...(borderColor ? { color: borderColor } : {}),
function applyAlignmentToFormat(
  format: SheetCellStyleFormat,
): void {
  if (
    typeof style.dockflowHorizontal === 'string' &&
    (HORIZONTAL_VALUES as readonly string[]).includes(style.dockflowHorizontal)
  ) {
  if (
    typeof style.dockflowVertical === 'string' &&
    (VERTICAL_VALUES as readonly string[]).includes(style.dockflowVertical)
  ) {
  if (style.bl !== undefined) format.bold = Boolean(style.bl);
  if (style.it !== undefined) format.italic = Boolean(style.it);
  const border = borderFormatFromStyleObject(style);
  if (border) format.border = border;
  applyAlignmentToFormat(style, format);
    format: cellStyleFormatFromCellStyle(resolveCellStyle(next, anchor)),
  const stored = materialise(next, style);
  return { workbook: next, style: structuredClone(stored) };
export interface MergeCellStylesOutcome {
  name: string;
  action: 'added' | 'skipped' | 'overwritten' | 'renamed';
  finalName?: string;
interface MergeReport {
  outcomes: MergeCellStylesOutcome[];
/** Source definitions plus built-ins its assignments reference. */
function incomingStyles(source: SheetWorkbook): SheetCellStyle[] {
  const incoming: SheetCellStyle[] = structuredClone(source.cellStyles);
  for (const cells of Object.values(source.cellStyleAssignments)) {
        incoming.push(builtIn);
  return incoming;
function recordSkip(report: MergeReport, name: string): void {
  report.outcomes.push({ name, action: 'skipped' });
  report.skipped.push(name);
function mergeOneStyle(
  next: SheetWorkbook,
  style: SheetCellStyle,
  onConflict: MergeCellStylesConflict,
  report: MergeReport,
): void {
  if (!isValidCellStyleName(style.name)) {
    recordSkip(report, style.name);
    return;
  const conflict = findCellStyle(next, style.name);
  if (conflict && onConflict === 'skip') {
    recordSkip(report, style.name);
    return;
  if (conflict && onConflict === 'overwrite') {
    let stored = next.cellStyles.find((s) => sameName(s.name, style.name));
    if (!stored) {
        recordSkip(report, style.name);
        return;
      stored = {
        name: conflict.name,
        ...(conflict.builtIn ? { builtIn: true } : {}),
        format: {},
      next.cellStyles.push(stored);
    stored.category = style.category ?? conflict.category;
    stored.format = styleFormat(style);
    if (style.protection) stored.protection = structuredClone(style.protection);
    else delete stored.protection;
    storeStyle(next, stored);
    reapplyToAssigned(next, stored);
    report.outcomes.push({ name: style.name, action: 'overwritten' });
    report.overwritten.push(conflict.name);
    return;
  if (next.cellStyles.length >= MAX_CELL_STYLES) {
    recordSkip(report, style.name);
    return;
  const finalName = conflict ? uniquifiedName(next, style.name) : style.name;
  const copy = storeStyle(next, {
    ...structuredClone(style),
    name: finalName,
    ...(conflict ? { builtIn: undefined } : {}),
    category: style.category ?? 'custom',
    format: styleFormat(style),
  next.cellStyles.push(copy);
  if (conflict) {
    report.outcomes.push({ name: style.name, action: 'renamed', finalName });
    report.renamed.push({ from: style.name, to: finalName });
  } else {
    report.outcomes.push({ name: style.name, action: 'added' });
    report.added.push(style.name);
 * Merge another workbook's cell styles into this one. Both option
 * shapes work (`{ source }`, `{ sourceWorkbook }`, plus the slice-12
 * `overwrite` flag as an alias for `onConflict: 'overwrite'`; when
 * both sources are passed `source` wins) and the result carries both
 * reports (`outcomes` and added/skipped/overwritten/renamed), so
 * either caller reads the shape it expects. Incoming styles are the
 * source definitions plus built-ins its assignments reference;
 * invalid names and styles beyond the workbook cap are skipped.
    source?: SheetWorkbook;
    sourceWorkbook?: SheetWorkbook;
    onConflict?: MergeCellStylesConflict;
    overwrite?: boolean;
  outcomes: MergeCellStylesOutcome[];
  const source = options.source ?? options.sourceWorkbook;
  if (!source) throw new Error('mergeCellStyles needs a source workbook');
  const onConflict = options.onConflict ?? (options.overwrite ? 'overwrite' : 'skip');
  const report: MergeReport = {
    outcomes: [],
    added: [],
    skipped: [],
    overwritten: [],
    renamed: [],
  for (const style of incomingStyles(source)) {
    mergeOneStyle(next, style, onConflict, report);
  return { workbook: next, ...report };
