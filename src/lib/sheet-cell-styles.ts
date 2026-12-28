import { parseA1Range } from './sheet-a1-range';
import {
  applyCellFormat,
  patchCellStyleObject,
  resolveCellStyle,
  type SheetBorderStyle,
  type SheetFormatPatch,
  type SheetUnderline,
} from './sheet-format';
import type { SheetCellStyle, SheetWorkbook } from './sheet-model';

/**
 * Home Styles cell-style engine (slice 15,
 * docs/plans/sheet-cell-styles.md). Pure over SheetWorkbook: the
 * built-in catalogue lives here as data, definitions materialise
 * into workbook.cellStyles on first use, assignments are
 * workbook-level "row,col" -> style name maps. Applying a style
 * materialises its format patch onto cells via the slice-11 engine;
 * modifying a style re-materialises onto assigned cells; deleting
 * keeps direct formatting (Excel semantics).
 */

export type { SheetCellStyle };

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
  format: SheetFormatPatch,
  protection?: SheetCellStyle['protection'],
): SheetCellStyle {
  return { name, builtIn: true, category, format, protection };
}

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
    );
    for (const percent of [20, 40, 60]) {
      styles.push(
        builtin(`${label} ${percent}%`, 'Themed Cell Styles', {
          fontColor: '#262626',
          fillColor: tint(accent, 1 - percent / 100),
        }),
      );
    }
  });
  return styles;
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
    }
  }
  for (const style of workbook.cellStyles) {
    if (materialised.has(style.name.toLowerCase())) out.push(structuredClone(style));
  }
  return out;
}

function findStyle(workbook: SheetWorkbook, name: string): SheetCellStyle | undefined {
  return listCellStyles(workbook).find((s) => sameName(s.name, name));
}

/** Ensure a definition is materialised in workbook.cellStyles; returns it. */
function materialise(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const existing = workbook.cellStyles.find((s) => sameName(s.name, style.name));
  if (existing) return existing;
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  }
  const copy = structuredClone(style);
  workbook.cellStyles.push(copy);
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (n) => !sameName(n, style.name),
  );
  return copy;
}

function findSheetId(workbook: SheetWorkbook, sheetName?: string): string {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet.id;
}

/** Re-materialise a definition onto every assigned cell (mutates the clone). */
function reapplyToAssigned(workbook: SheetWorkbook, style: SheetCellStyle): number {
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
      const next = patchCellStyleObject(base, style.format, row, column);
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
  options: { sheetName?: string; range: string; styleName: string },
): { workbook: SheetWorkbook; applied: number } {
  const style = findStyle(workbook, options.styleName.trim());
  if (!style) throw new Error(`Cell style not found: ${options.styleName}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  let next = structuredClone(workbook);
  if (sameName(style.name, 'Normal')) {
    next = applyCellFormat(next, {
      sheetName: options.sheetName,
      range: options.range,
      format: { clearFormats: true },
    }).workbook;
  }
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
    }
  }
  return { workbook: next, applied };
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    format: SheetFormatPatch;
    protection?: SheetCellStyle['protection'];
    category?: string;
  },
): { workbook: SheetWorkbook; created: boolean; reapplied: number } {
  const name = assertValidName(options.name);
  const next = structuredClone(workbook);
  const existing = findStyle(next, name);
  const definition: SheetCellStyle = {
    name: existing?.name ?? name,
    builtIn: existing?.builtIn,
    category: options.category ?? existing?.category ?? 'Custom',
    format: structuredClone(options.format),
    protection: options.protection ?? existing?.protection,
  };
  const stored = materialise(next, definition);
  stored.format = definition.format;
  stored.protection = definition.protection;
  stored.category = definition.category;
  const reapplied = reapplyToAssigned(next, stored);
  return { workbook: next, created: !existing, reapplied };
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
): { workbook: SheetWorkbook; name: string } {
  const source = findStyle(workbook, options.sourceName.trim());
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? assertValidName(options.name) : `${source.name} Copy`;
  const next = structuredClone(workbook);
  const name = uniquifiedName(next, base);
  materialise(next, {
    name,
    category: source.category ?? 'Custom',
    format: structuredClone(source.format),
    protection: structuredClone(source.protection),
  });
  return { workbook: next, name };
}

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; unassigned: number } {
  const style = findStyle(workbook, options.name.trim());
  if (!style) throw new Error(`Cell style not found: ${options.name}`);
  if (sameName(style.name, 'Normal')) throw new Error('The Normal cell style cannot be deleted');
  const next = structuredClone(workbook);
  next.cellStyles = next.cellStyles.filter((s) => !sameName(s.name, style.name));
  if (style.builtIn && !next.deletedBuiltInCellStyles.some((n) => sameName(n, style.name))) {
    next.deletedBuiltInCellStyles.push(style.name);
  }
  let unassigned = 0;
  for (const assignments of Object.values(next.cellStyleAssignments)) {
    for (const [key, assignedName] of Object.entries(assignments)) {
      if (sameName(assignedName, style.name)) {
        delete assignments[key];
        unassigned++;
      }
    }
  }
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
  const bd = style.bd as Record<string, { s?: number; cl?: { rgb?: string } }> | undefined;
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
  }
  return Object.keys(edges).length ? { edges, style: borderStyle, color: borderColor } : undefined;
}

function applyAlignmentPatch(style: Record<string, unknown>, patch: SheetFormatPatch): void {
  const horizontalByCode: Record<number, SheetFormatPatch['horizontal']> = {
    1: 'left',
    2: 'center',
    3: 'right',
    4: 'justify',
    6: 'distributed',
  };
  if (style.dockflowHorizontal === 'fill' || style.dockflowHorizontal === 'centerContinuous') {
    patch.horizontal = style.dockflowHorizontal;
  } else if (typeof style.ht === 'number' && horizontalByCode[style.ht]) {
    patch.horizontal = horizontalByCode[style.ht];
  }
  const verticalByCode: Record<number, SheetFormatPatch['vertical']> = {
    1: 'top',
    2: 'middle',
    3: 'bottom',
  };
  if (style.dockflowVertical === 'justify' || style.dockflowVertical === 'distributed') {
    patch.vertical = style.dockflowVertical;
  } else if (typeof style.vt === 'number' && verticalByCode[style.vt]) {
    patch.vertical = verticalByCode[style.vt];
  }
  if (style.tb === 3) patch.wrap = true;
  if (style.stf) patch.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') patch.indent = style.dockflowIndent;
  const tr = style.tr as { a?: number; v?: number } | undefined;
  if (tr?.v) patch.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) patch.orientation = tr.a;
  if (style.td === 2) patch.textDirection = 'rtl';
  if (style.td === 1) patch.textDirection = 'ltr';
}

/** Inverse of the slice-11 style encoding, for new-style-from-selection. */
function formatPatchFromStyleObject(style: Record<string, unknown>): SheetFormatPatch {
  const patch: SheetFormatPatch = {};
  if (typeof style.ff === 'string') patch.fontFamily = style.ff;
  if (typeof style.fs === 'number') patch.fontSize = style.fs;
  if (style.bl !== undefined) patch.bold = Boolean(style.bl);
  if (style.it !== undefined) patch.italic = Boolean(style.it);
  const ul = style.ul as { s?: number; t?: number } | undefined;
  if (ul?.s) patch.underline = UNDERLINE_BY_CODE[ul.t ?? 12] ?? 'single';
  const st = style.st as { s?: number } | undefined;
  if (st?.s) patch.strikethrough = true;
  if (style.va === 3) patch.baseline = 'superscript';
  if (style.va === 2) patch.baseline = 'subscript';
  const cl = style.cl as { rgb?: string } | undefined;
  if (cl?.rgb) patch.fontColor = cl.rgb;
  const bg = style.bg as { rgb?: string } | undefined;
  if (bg?.rgb) patch.fillColor = bg.rgb;
  const border = borderPatchFromStyleObject(style);
  if (border) patch.border = border;
  applyAlignmentPatch(style, patch);
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) patch.numberFormat = n.pattern;
  return patch;
}

export function cellStyleFromSelection(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string;
    range: string;
    name: string;
    protection?: SheetCellStyle['protection'];
  },
): { workbook: SheetWorkbook; style: SheetCellStyle } {
  const name = assertValidName(options.name);
  if (findStyle(workbook, name)) throw new Error(`Cell style already exists: ${name}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = structuredClone(workbook);
  const sheetId = findSheetId(next, options.sheetName);
  const sheet = next.sheets[sheetId] as NonNullable<SheetWorkbook['sheets'][string]>;
  const anchor = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  const style: SheetCellStyle = {
    name,
    category: 'Custom',
    format: formatPatchFromStyleObject(resolveCellStyle(next, anchor)),
    protection: options.protection,
  };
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
    }
  }
  return { workbook: next, style: structuredClone(style) };
}

export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: {
    sourceWorkbook: SheetWorkbook;
    onConflict?: 'skip' | 'overwrite' | 'rename';
  },
): {
  workbook: SheetWorkbook;
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
} {
  const onConflict = options.onConflict ?? 'skip';
  const next = structuredClone(workbook);
  const added: string[] = [];
  const skipped: string[] = [];
  const overwritten: string[] = [];
  const renamed: { from: string; to: string }[] = [];
  for (const source of options.sourceWorkbook.cellStyles) {
    if (!isValidCellStyleName(source.name)) {
      skipped.push(source.name);
      continue;
    }
    const existing = findStyle(next, source.name);
    if (!existing) {
      if (next.cellStyles.length >= MAX_CELL_STYLES) {
        skipped.push(source.name);
        continue;
      }
      materialise(next, { ...structuredClone(source), category: source.category ?? 'Custom' });
      added.push(source.name);
      continue;
    }
    if (onConflict === 'skip') {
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
    }
  }
  return { workbook: next, added, skipped, overwritten, renamed };
}
