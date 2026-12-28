import { parseA1Range } from './sheet-a1-range';
import { SHEET_BUILT_IN_CELL_STYLES } from './sheet-cell-style-catalogue';
import {
  applyCellFormatToCells,
  patchCellStyleObject,
  resolveCellStyle,
  type SheetBorderStyle,
  type SheetFormatPatch,
  type SheetUnderline,
} from './sheet-format';
import type {
  SheetCellStyle,
  SheetCellStyleFormat,
  SheetWorkbook,
  SheetWorksheet,
} from './sheet-model';

/**
 * Home Styles cell-style engine (docs/plans/sheet-cell-styles.md).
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
 */

export type { SheetCellStyle };

const MAX_CELL_STYLES = 512;
const MAX_STYLE_CELLS = 262_144;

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

export function normalizeCellStyleName(name: string): string {
  const trimmed = name.trim();
  if (!isValidCellStyleName(trimmed)) {
    throw new Error(`Invalid cell style name: ${name}`);
  }
  return trimmed;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Keep `format` and the slice-12 `patch` record in sync (mutates). */
function mirrorPatch(style: SheetCellStyle): SheetCellStyle {
  if (!style.format || !Object.keys(style.format).length) {
    style.format = structuredClone(style.patch ?? {}) as SheetCellStyle['format'];
  }
  style.patch = structuredClone(style.format) as Record<string, unknown>;
  return style;
}

function tint(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const ACCENT_COLORS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

/**
 * The one built-in catalogue: the Excel gallery data in
 * sheet-cell-style-catalogue ('20% - Accent1', Hyperlink, Comma [0],
 * category keys the gallery translates) plus the names only the
 * slice-15 gallery carried ('Accent1 20%' variants, Output), so a
 * style from either surface resolves, previews and applies.
 */
export function builtinCellStyles(): SheetCellStyle[] {
  const styles = structuredClone(SHEET_BUILT_IN_CELL_STYLES);
  styles.push({
    name: 'Output',
    builtIn: true,
    category: 'dataModel',
    format: {
      bold: true,
      fontColor: '#3f3f3f',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    },
  });
  ACCENT_COLORS.forEach((accent, index) => {
    for (const percent of [20, 40, 60]) {
      styles.push({
        name: `Accent${index + 1} ${percent}%`,
        builtIn: true,
        category: 'themed',
        format: { fontColor: '#262626', fillColor: tint(accent, 1 - percent / 100) },
      });
    }
  });
  return styles.map((style) => mirrorPatch(style));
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

/** Catalogue with per-style assignment counts (named-style procedures). */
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
      assigned: workbook ? assignedCount(workbook, defined.name) : 0,
    });
  }
  return { styles };
}

/** Effective format: a non-empty `format` wins, else the slice-12 `patch`. */
function styleFormat(style: SheetCellStyle): SheetFormatPatch {
  if (style.format && Object.keys(style.format).length) {
    return structuredClone(style.format) as SheetFormatPatch;
  }
  return structuredClone(style.patch ?? style.format ?? {}) as SheetFormatPatch;
}

/** Store a definition with `format`/`patch` mirrored; clears any tombstone. */
function storeStyle(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const format = styleFormat(style);
  style.format = format;
  style.patch = structuredClone(format) as Record<string, unknown>;
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, style.name),
  );
  return style;
}

/** Ensure a definition is materialised in workbook.cellStyles; returns it. */
function materialise(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const existing = workbook.cellStyles.find((s) => sameName(s.name, style.name));
  if (existing) return existing;
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  }
  const copy = storeStyle(workbook, structuredClone(style));
  workbook.cellStyles.push(copy);
  return copy;
}

function findSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}

/** Re-materialise a definition onto every assigned cell (mutates the clone). */
function reapplyToAssigned(workbook: SheetWorkbook, style: SheetCellStyle): number {
  const format = styleFormat(style);
  let reapplied = 0;
  for (const [sheetId, assignments] of Object.entries(workbook.cellStyleAssignments)) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet) continue;
    for (const [key, assignedName] of Object.entries(assignments)) {
      if (!sameName(assignedName, style.name)) continue;
      const [row, column] = key.split(',').map(Number) as [number, number];
      if (!Number.isInteger(row) || !Number.isInteger(column)) continue;
      sheet.cellData[String(row)] ??= {};
      const rowData = sheet.cellData[String(row)] as Record<string, { s?: unknown }>;
      rowData[String(column)] ??= {};
      const cell = rowData[String(column)] as {
        s?: string | Record<string, unknown>;
        v?: unknown;
        f?: string;
      };
      const base = sameName(style.name, 'Normal') ? {} : resolveCellStyle(workbook, cell);
      const next = patchCellStyleObject(base, format, row, column);
      if (Object.keys(next).length) cell.s = next;
      else delete cell.s;
      if (cell.v === undefined && !cell.f && !cell.s) delete rowData[String(column)];
      reapplied++;
    }
  }
  return reapplied;
}

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; styleName: string },
): { workbook: SheetWorkbook; applied: number } {
  const styleName = normalizeCellStyleName(options.styleName);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  let next = structuredClone(workbook);
  const visible = findCellStyle(next, styleName);
  if (!visible) throw new Error(`Cell style not found: ${options.styleName}`);
  const style = materialise(next, visible);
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
  const isNormal = sameName(style.name, 'Normal');
  if (isNormal) {
    // Normal resets the cell first, then its own format applies.
    next = applyCellFormatToCells(next, {
      sheetName: sheet.name,
      cells,
      format: { clearFormats: true },
    }).workbook;
  }
  const result = applyCellFormatToCells(next, {
    sheetName: sheet.name,
    cells,
    format: styleFormat(style),
  });
  next = result.workbook;
  // Normal clears the assignment: no assignment is Normal.
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (const [row, column] of cells) {
    const key = `${row},${column}`;
    if (isNormal) delete assignments[key];
    else assignments[key] = style.name;
  }
  if (!Object.keys(assignments).length) delete next.cellStyleAssignments[sheet.id];
  return { workbook: next, applied: result.formatted };
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    format?: SheetFormatPatch | undefined;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
    sourceName?: string | undefined;
    category?: string | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle; created: boolean; reapplied: number } {
  const name = normalizeCellStyleName(options.name);
  const next = structuredClone(workbook);
  if (options.sourceName) {
    // Duplicate: source must exist, target name must be free.
    const source = findCellStyle(next, normalizeCellStyleName(options.sourceName));
    if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
    if (findCellStyle(next, name)) throw new Error(`Cell style already exists: ${name}`);
    const protection = options.protection ?? source.protection;
    const copy: SheetCellStyle = {
      name,
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? styleFormat(source)),
      ...(protection ? { protection: structuredClone(protection) } : {}),
    };
    const stored = materialise(next, copy);
    return { workbook: next, style: structuredClone(stored), created: true, reapplied: 0 };
  }
  const existing = findCellStyle(next, name);
  const protection = options.protection ?? existing?.protection;
  const definition: SheetCellStyle = {
    name: existing?.name ?? name,
    ...(existing?.builtIn ? { builtIn: true } : {}),
    category: options.category ?? existing?.category ?? 'custom',
    format: structuredClone(options.format ?? (existing ? styleFormat(existing) : {})),
    ...(protection ? { protection: structuredClone(protection) } : {}),
  };
  const stored = materialise(next, definition);
  stored.name = definition.name;
  stored.category = definition.category;
  if (definition.builtIn) stored.builtIn = true;
  else delete stored.builtIn;
  stored.format = definition.format;
  if (definition.protection) stored.protection = definition.protection;
  else delete stored.protection;
  storeStyle(next, stored);
  const reapplied = reapplyToAssigned(next, stored);
  return {
    workbook: next,
    style: structuredClone(stored),
    created: !existing,
    reapplied,
  };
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
  options: { sourceName: string; name?: string | undefined },
): { workbook: SheetWorkbook; name: string; style: SheetCellStyle } {
  const source = findCellStyle(workbook, normalizeCellStyleName(options.sourceName));
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? normalizeCellStyleName(options.name) : `${source.name} Copy`;
  const next = structuredClone(workbook);
  const name = uniquifiedName(next, base);
  const stored = materialise(next, {
    name,
    category: source.category ?? 'custom',
    format: styleFormat(source),
    ...(source.protection ? { protection: structuredClone(source.protection) } : {}),
  });
  return { workbook: next, name, style: structuredClone(stored) };
}

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; unassigned: number } {
  const name = normalizeCellStyleName(options.name);
  if (sameName(name, 'Normal')) throw new Error('The Normal style cannot be deleted');
  const style = findCellStyle(workbook, name);
  if (!style) throw new Error(`Cell style not found: ${name}`);
  const next = structuredClone(workbook);
  next.cellStyles = next.cellStyles.filter((s) => !sameName(s.name, style.name));
  const builtIn = builtInStyle(style.name);
  if (builtIn && !isDeletedBuiltIn(next, builtIn.name)) {
    next.deletedBuiltInCellStyles.push(builtIn.name);
  }
  let unassigned = 0;
  for (const [sheetId, cells] of Object.entries(next.cellStyleAssignments)) {
    for (const [key, assigned] of Object.entries(cells)) {
      if (sameName(assigned, style.name)) {
        delete cells[key];
        unassigned++;
      }
    }
    if (!Object.keys(cells).length) delete next.cellStyleAssignments[sheetId];
  }
  // Cells keep their direct formatting (Excel behaviour).
  return { workbook: next, unassigned };
}

const UNDERLINE_BY_CODE: Record<number, SheetUnderline> = {
  12: 'single',
  10: 'double',
  18: 'singleAccounting',
  19: 'doubleAccounting',
};
const BORDER_BY_CODE: Record<number, SheetBorderStyle> = {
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

function borderFormatFromStyleObject(
  style: Record<string, unknown>,
): SheetCellStyleFormat['border'] | undefined {
  const bd = style.bd as Record<string, { s?: number; cl?: { rgb?: string } }> | undefined;
  if (!bd || !Object.keys(bd).length) return undefined;
  const edges: Partial<Record<BorderEdgeName, boolean>> = {};
  let borderStyle: SheetBorderStyle | undefined;
  let borderColor: string | undefined;
  for (const [key, edgeName] of BORDER_EDGE_KEYS) {
    const edge = bd[key];
    if (!edge?.s) continue;
    edges[edgeName] = true;
    borderStyle ??= BORDER_BY_CODE[edge.s] ?? 'thin';
    borderColor ??= edge.cl?.rgb;
  }
  if (!Object.keys(edges).length) return undefined;
  return {
    edges,
    ...(borderStyle ? { style: borderStyle } : {}),
    ...(borderColor ? { color: borderColor } : {}),
  };
}

function applyAlignmentToFormat(
  style: Record<string, unknown>,
  format: SheetCellStyleFormat,
): void {
  if (
    typeof style.dockflowHorizontal === 'string' &&
    (HORIZONTAL_VALUES as readonly string[]).includes(style.dockflowHorizontal)
  ) {
    format.horizontal = style.dockflowHorizontal as SheetCellStyleFormat['horizontal'];
  } else if (typeof style.ht === 'number' && HORIZONTAL_BY_CODE[style.ht]) {
    format.horizontal = HORIZONTAL_BY_CODE[style.ht];
  }
  if (
    typeof style.dockflowVertical === 'string' &&
    (VERTICAL_VALUES as readonly string[]).includes(style.dockflowVertical)
  ) {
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
}

/** Inverse of the slice-11 style encoding, for new-style-from-selection. */
export function cellStyleFormatFromCellStyle(style: Record<string, unknown>): SheetCellStyleFormat {
  const format: SheetCellStyleFormat = {};
  if (typeof style.ff === 'string') format.fontFamily = style.ff;
  if (typeof style.fs === 'number') format.fontSize = style.fs;
  if (style.bl !== undefined) format.bold = Boolean(style.bl);
  if (style.it !== undefined) format.italic = Boolean(style.it);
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
  const border = borderFormatFromStyleObject(style);
  if (border) format.border = border;
  applyAlignmentToFormat(style, format);
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) format.numberFormat = n.pattern;
  return format;
}

export function cellStyleFromSelection(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    name: string;
    protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = normalizeCellStyleName(options.name);
  if (findCellStyle(workbook, name)) throw new Error(`Cell style already exists: ${name}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const cellCount =
    (parsed.endRow - parsed.startRow + 1) * (parsed.endColumn - parsed.startColumn + 1);
  if (cellCount > MAX_STYLE_CELLS) {
    throw new Error(`Range too large for a cell style: ${cellCount} cells`);
  }
  const next = structuredClone(workbook);
  const sheet = findSheet(next, options.sheetName);
  const anchor = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  const style: SheetCellStyle = {
    name,
    category: 'custom',
    format: cellStyleFormatFromCellStyle(resolveCellStyle(next, anchor)),
    protection: options.protection ?? { locked: true },
  };
  const stored = materialise(next, style);
  // The new style is assigned to the selection it was captured from.
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (let row = parsed.startRow; row <= parsed.endRow; row++) {
    for (let column = parsed.startColumn; column <= parsed.endColumn; column++) {
      assignments[`${row},${column}`] = stored.name;
    }
  }
  return { workbook: next, style: structuredClone(stored) };
}

export type MergeCellStylesConflict = 'skip' | 'overwrite' | 'rename';

export interface MergeCellStylesOutcome {
  name: string;
  action: 'added' | 'skipped' | 'overwritten' | 'renamed';
  finalName?: string | undefined;
}

interface MergeReport {
  outcomes: MergeCellStylesOutcome[];
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
}

/** Source definitions plus built-ins its assignments reference. */
function incomingStyles(source: SheetWorkbook): SheetCellStyle[] {
  const incoming: SheetCellStyle[] = structuredClone(source.cellStyles);
  const incomingNames = new Set(incoming.map((style) => style.name.toLowerCase()));
  for (const cells of Object.values(source.cellStyleAssignments)) {
    for (const assigned of Object.values(cells)) {
      if (incomingNames.has(assigned.toLowerCase())) continue;
      const builtIn = builtInStyle(assigned);
      if (builtIn) {
        incoming.push(builtIn);
        incomingNames.add(assigned.toLowerCase());
      }
    }
  }
  return incoming;
}

function recordSkip(report: MergeReport, name: string): void {
  report.outcomes.push({ name, action: 'skipped' });
  report.skipped.push(name);
}

function mergeOneStyle(
  next: SheetWorkbook,
  style: SheetCellStyle,
  onConflict: MergeCellStylesConflict,
  report: MergeReport,
): void {
  if (!isValidCellStyleName(style.name)) {
    recordSkip(report, style.name);
    return;
  }
  const conflict = findCellStyle(next, style.name);
  if (conflict && onConflict === 'skip') {
    recordSkip(report, style.name);
    return;
  }
  if (conflict && onConflict === 'overwrite') {
    let stored = next.cellStyles.find((s) => sameName(s.name, style.name));
    if (!stored) {
      if (next.cellStyles.length >= MAX_CELL_STYLES) {
        recordSkip(report, style.name);
        return;
      }
      stored = {
        name: conflict.name,
        ...(conflict.builtIn ? { builtIn: true } : {}),
        format: {},
      };
      next.cellStyles.push(stored);
    }
    stored.category = style.category ?? conflict.category;
    stored.format = styleFormat(style);
    if (style.protection) stored.protection = structuredClone(style.protection);
    else delete stored.protection;
    storeStyle(next, stored);
    reapplyToAssigned(next, stored);
    report.outcomes.push({ name: style.name, action: 'overwritten' });
    report.overwritten.push(conflict.name);
    return;
  }
  if (next.cellStyles.length >= MAX_CELL_STYLES) {
    recordSkip(report, style.name);
    return;
  }
  const finalName = conflict ? uniquifiedName(next, style.name) : style.name;
  const copy = storeStyle(next, {
    ...structuredClone(style),
    name: finalName,
    ...(conflict ? { builtIn: undefined } : {}),
    category: style.category ?? 'custom',
    format: styleFormat(style),
  });
  next.cellStyles.push(copy);
  if (conflict) {
    report.outcomes.push({ name: style.name, action: 'renamed', finalName });
    report.renamed.push({ from: style.name, to: finalName });
  } else {
    report.outcomes.push({ name: style.name, action: 'added' });
    report.added.push(style.name);
  }
}

/**
 * Merge another workbook's cell styles into this one. Both option
 * shapes work (`{ source }`, `{ sourceWorkbook }`, plus the slice-12
 * `overwrite` flag as an alias for `onConflict: 'overwrite'`; when
 * both sources are passed `source` wins) and the result carries both
 * reports (`outcomes` and added/skipped/overwritten/renamed), so
 * either caller reads the shape it expects. Incoming styles are the
 * source definitions plus built-ins its assignments reference;
 * invalid names and styles beyond the workbook cap are skipped.
 */
export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: {
    source?: SheetWorkbook | undefined;
    sourceWorkbook?: SheetWorkbook | undefined;
    onConflict?: MergeCellStylesConflict | undefined;
    overwrite?: boolean | undefined;
  },
): {
  workbook: SheetWorkbook;
  outcomes: MergeCellStylesOutcome[];
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
} {
  const source = options.source ?? options.sourceWorkbook;
  if (!source) throw new Error('mergeCellStyles needs a source workbook');
  const onConflict = options.onConflict ?? (options.overwrite ? 'overwrite' : 'skip');
  const next = structuredClone(workbook);
  const report: MergeReport = {
    outcomes: [],
    added: [],
    skipped: [],
    overwritten: [],
    renamed: [],
  };
  for (const style of incomingStyles(source)) {
    mergeOneStyle(next, style, onConflict, report);
  }
  return { workbook: next, ...report };
}
