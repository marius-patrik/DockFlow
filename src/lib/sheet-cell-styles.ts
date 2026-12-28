import { parseA1Range } from './sheet-a1-range';
import { SHEET_BUILT_IN_CELL_STYLES } from './sheet-cell-style-catalogue';
import {
  applyCellFormat,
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
 * Pure over SheetWorkbook; procedures run it server-side. Apply
 * materialises direct formatting via slice 11 and records the
 * assignment; modify re-materialises; delete keeps direct formatting.
 *
 * Two implementations of this engine landed in parallel (the
 * catalogue-file variant and slice 15's inline-catalogue variant);
 * this module is their union: both accent naming schemes
 * (`20% - Accent1` and `Accent1 20%`), both merge input shapes
 * (`source` / `sourceWorkbook`) and both return shapes
 * (`outcomes` plus `added`/`skipped`/`overwritten`/`renamed`,
 * `style` plus `created`) are supported. Definitions mirror
 * `format` into `patch` so the slice-12 engine (sheet-styles)
 * sees the same styles.
 * Home Styles cell-style engine (slice 15, docs/plans/sheet-cell-styles.md).
 * Pure over SheetWorkbook; procedures run it server-side. The built-in
 * catalogue lives in sheet-cell-style-catalogue (plus the slice-15
 * builtinCellStyles list below); definitions materialise into
 * workbook.cellStyles on first use, assignments are workbook-level
 * "row,col" -> style name maps. Apply materialises direct formatting
 * via slice 11 and records the assignment; modify re-materialises onto
 * assigned cells; delete keeps direct formatting (Excel semantics).
 * Writers mirror `format` and the slice-12 `patch` record so either
 * engine sees the other's styles.
 */

export type { SheetCellStyle };

const MAX_CELL_STYLES = 512;
const MAX_STYLE_CELLS = 262_144;
const MAX_CELL_STYLES = 512;

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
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
/** Effective format: `format` wins, slice-12 `patch` record is the fallback. */
function effectiveFormat(style: SheetCellStyle): SheetFormatPatch {
  if (style.format && Object.keys(style.format).length) return style.format;
  return (style.patch ?? style.format ?? {}) as SheetFormatPatch;
/** Mirror format into the slice-12 `patch` record (and back when empty). */
function mirrorPatch(style: SheetCellStyle): SheetCellStyle {
  const format = effectiveFormat(style);
  style.format = structuredClone(format);
  style.patch = structuredClone(format);
  return style;
}

export function normalizeCellStyleName(name: string): string {
  const trimmed = name.trim();
  if (!isValidCellStyleName(trimmed)) {
    throw new Error(`Invalid cell style name: ${name}`);
  }
  return trimmed;
}

function assertValidName(name: string): string {
  return normalizeCellStyleName(name);
}

/** Mirror `format` into the slice-12 `patch` field (and back). */
function mirrored(style: SheetCellStyle): SheetCellStyle {
  const copy = structuredClone(style);
  const format = (copy.format ?? copy.patch ?? {}) as SheetCellStyle['format'];
  copy.format = structuredClone(format);
  copy.patch = structuredClone(format) as Record<string, unknown>;
  return copy;
}

function tint(hex: string, amount: number): string {
  const channels = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

/**
 * Built-in catalogue: the catalogue-file definitions, enriched with
 * the slice-15 definitions they lacked (Normal font, Linked Cell
 * underline, Heading 3/4 size, Output) plus slice 15's
 * `AccentN NN%` naming variants alongside Excel's `NN% - AccentN`.
 */
let builtinCache: SheetCellStyle[] | undefined;

function buildBuiltinCellStyles(): SheetCellStyle[] {
  const styles = SHEET_BUILT_IN_CELL_STYLES.map((style) => {
    const copy = mirrored(style);
    if (copy.name === 'Normal') {
      copy.format = { fontFamily: 'Calibri', fontSize: 11, ...copy.format };
    }
    if (copy.name === 'Linked Cell') copy.format.underline ??= 'single';
    if (copy.name === 'Heading 3' || copy.name === 'Heading 4') copy.format.fontSize ??= 11;
    return mirrored(copy);
  });
  const noteIndex = styles.findIndex((style) => style.name === 'Note');
  styles.splice(
    noteIndex >= 0 ? noteIndex + 1 : styles.length,
    0,
    mirrored({
      name: 'Output',
      builtIn: true,
      category: 'dataModel',
      format: {
        bold: true,
        fontColor: '#3f3f3f',
        fillColor: '#f2f2f2',
        border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
      },
      patch: {},
    }),
  );
  ACCENTS.forEach((accent, index) => {
    const label = `Accent${index + 1}`;
    for (const percent of [20, 40, 60]) {
      styles.push(
        mirrored({
          name: `${label} ${percent}%`,
          builtIn: true,
          category: 'Themed Cell Styles',
          format: {
            fontColor: '#262626',
            fillColor: tint(accent, 1 - percent / 100),
          },
          patch: {},
        }),
      );
    }
  });
  return styles;
}

export function builtinCellStyles(): SheetCellStyle[] {
  builtinCache ??= buildBuiltinCellStyles();
  return structuredClone(builtinCache);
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
  builtinCache ??= buildBuiltinCellStyles();
  const found = builtinCache.find((style) => sameName(style.name, name));
  return found ? structuredClone(found) : undefined;
/** Excel cell-style name rules: trimmed, no `[]:*?/\\` or controls. */
export function isValidCellStyleName(name: string): boolean {
  const trimmed = name.trim();
  return (
    trimmed.length >= 1 &&
    trimmed.length <= 255 &&
    trimmed === name &&
    !/[[\]:*?/\\]/.test(name) &&
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting controls is the point
    !/[\u0000-\u001f\u007f]/.test(name)
function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
    SHEET_BUILT_IN_CELL_STYLES.find((style) => sameName(style.name, name)) ??
    builtinCellStyles().find((style) => sameName(style.name, name))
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

function findStyle(workbook: SheetWorkbook, name: string): SheetCellStyle | undefined {
  return findCellStyle(workbook, name);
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
      out.push(structuredClone(override));
      out.push(mirrored(override));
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
      assigned: assignedCount(workbook as SheetWorkbook, defined.name),
    });
    if (materialised.has(style.name.toLowerCase())) out.push(mirrored(style));
  }
  return out;
}

export function cellStyleCatalogue(workbook?: SheetWorkbook) {
  const styles = (workbook ? listCellStyles(workbook) : builtinCellStyles()).map((style) => ({
    ...style,
    assigned: workbook ? assignedCount(workbook, style.name) : 0,
  }));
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
function findSheetId(workbook: SheetWorkbook, sheetName?: string): string {
  return findSheet(workbook, sheetName).id;
}

function materialise(workbook: SheetWorkbook, definition: SheetCellStyle): SheetCellStyle {
  const existing = workbook.cellStyles.find((s) => sameName(s.name, definition.name));
  if (existing) return existing;
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  }
  const copy = storeStyle(workbook, structuredClone(style));
  const copy = mirrored(definition);
  workbook.cellStyles.push(copy);
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (n) => !sameName(n, definition.name),
  );
  return copy;
}

function findSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
/** Materialise a visible (built-in or defined) style by name. */
function materialiseByName(workbook: SheetWorkbook, name: string): SheetCellStyle {
  const existing = workbook.cellStyles.find((style) => sameName(style.name, name));
  if (existing) return existing;
  const visible = findCellStyle(workbook, name);
  if (!visible) throw new Error(`Cell style not found: ${name}`);
  return materialise(workbook, visible);
}

/** Re-materialise a definition onto every assigned cell (mutates the clone). */
function reapplyToAssigned(workbook: SheetWorkbook, style: SheetCellStyle): number {
  const format = styleFormat(style);
  const builtIn = builtInStyle(name);
  if (!builtIn || isDeletedBuiltIn(workbook, name)) {
    throw new Error(`Cell style not found: ${name}`);
  }
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  const copy = mirrorPatch(structuredClone(builtIn));
  workbook.cellStyles.push(copy);
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, copy.name),
  );
  return copy;
function reapplyStyle(
  workbook: SheetWorkbook,
  style: SheetCellStyle,
): { workbook: SheetWorkbook; reapplied: number } {
  let next = workbook;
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
      const next = patchCellStyleObject(
        base,
        (style.format ?? style.patch ?? {}) as SheetFormatPatch,
        row,
        column,
      );
      if (Object.keys(next).length) cell.s = next;
      else delete cell.s;
      if (cell.v === undefined && !cell.f && !cell.s) delete rowData[String(column)];
      reapplied++;
    }
  }
  return reapplied;
    if (!targets.length) continue;
    const result = applyCellFormatToCells(next, {
      sheetName: sheet.name,
      cells: targets,
      format: effectiveFormat(style),
    });
    next = result.workbook;
    reapplied += result.formatted;
  return { workbook: next, reapplied };
}

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; styleName: string },
): { workbook: SheetWorkbook; applied: number; formatted: number; styleName: string } {
  const styleName = normalizeCellStyleName(options.styleName);
  const visible = findCellStyle(workbook, styleName);
  if (!visible) throw new Error(`Cell style not found: ${options.styleName}`);
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  let next = structuredClone(workbook);
  const visible = findCellStyle(next, styleName);
  if (!visible) throw new Error(`Cell style not found: ${options.styleName}`);
  const style = materialise(next, visible);
  const style = materialiseByName(next, visible.name);
  const sheet = findSheet(next, options.sheetName);
  // Applying Normal clears direct formatting first, then applies the
  // (possibly modified) Normal definition; the assignment is cleared
  // (cells return to Normal, matching xlsx import which skips Normal).
  if (sameName(style.name, 'Normal')) {
    next = applyCellFormat(next, {
      sheetName: sheet.name,
      range: options.range,
      format: { clearFormats: true },
    }).workbook;
  }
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
    // Normal clears direct formatting first (Excel semantics).
    format: sameName(style.name, 'Normal') ? { clearFormats: true } : effectiveFormat(style),
  });
  next = result.workbook;
  // Normal clears the assignment: no assignment is Normal.
    format: (style.format ?? style.patch ?? {}) as SheetFormatPatch,
  next.cellStyleAssignments[sheet.id] ??= {};
  const assignments = next.cellStyleAssignments[sheet.id] as Record<string, string>;
  for (const [row, column] of cells) {
    const key = `${row},${column}`;
    if (isNormal) delete assignments[key];
    else assignments[key] = style.name;
  }
  if (!Object.keys(assignments).length) delete next.cellStyleAssignments[sheet.id];
  return {
    workbook: next,
    applied: result.formatted,
    formatted: result.formatted,
    styleName: style.name,
  };
}

export function upsertCellStyle(
  workbook: SheetWorkbook,
  options: {
    name: string;
    format?: SheetFormatPatch;
    protection?: { locked?: boolean; hidden?: boolean };
    category?: string;
    sourceName?: string;
    category?: string;
  },
): { workbook: SheetWorkbook; style: SheetCellStyle; created: boolean; reapplied: number } {
  const name = normalizeCellStyleName(options.name);
  const name = assertValidName(options.name);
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
    const copy = mirrored({
      category: options.category ?? 'Custom',
      format: structuredClone(options.format ?? source.format ?? source.patch ?? {}),
      patch: {},
      ...((options.protection ?? source.protection)
        ? { protection: structuredClone(options.protection ?? source.protection) }
        : {}),
    });
    next.cellStyles.push(copy);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: mirrored(copy), created: true, reapplied: 0 };
  const existing = findStyle(next, name);
    builtIn: existing?.builtIn,
    category: options.category ?? existing?.category ?? 'Custom',
    format: structuredClone(options.format ?? existing?.format ?? existing?.patch ?? {}),
    patch: {},
    protection: options.protection ?? existing?.protection,
  stored.format = structuredClone(definition.format);
  stored.patch = structuredClone(definition.format) as Record<string, unknown>;
  stored.protection = definition.protection ? structuredClone(definition.protection) : undefined;
  return { workbook: next, style: mirrored(stored), created: !existing, reapplied };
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
  return { workbook: next, name };
): { workbook: SheetWorkbook; name: string; style: SheetCellStyle } {
  const source = findStyle(workbook, options.sourceName.trim());
  const base = options.name ? assertValidName(options.name) : `${source.name} Copy`;
  const stored = materialise(next, {
    category: source.category ?? 'Custom',
    format: structuredClone(source.format ?? source.patch ?? {}),
    patch: {},
    protection: structuredClone(source.protection),
  return { workbook: next, name, style: mirrored(stored) };
  return { workbook: next, name, style: structuredClone(stored) };
      format: structuredClone(options.format ?? effectiveFormat(source)),
    const protection = options.protection ?? source.protection;
    if (protection) copy.protection = structuredClone(protection);
    next.cellStyles.push(mirrorPatch(copy));
    return { workbook: next, style: structuredClone(copy), created: true, reapplied: 0 };
  const existing = next.cellStyles.find((style) => sameName(style.name, name));
  const style =
    existing ??
    (builtInStyle(name) && !isDeletedBuiltIn(next, name) ? materialise(next, name) : undefined);
  if (!style) {
    const created: SheetCellStyle = {
      name,
      category: options.category ?? 'custom',
      format: structuredClone(options.format ?? {}),
    if (options.protection) created.protection = structuredClone(options.protection);
    next.cellStyles.push(mirrorPatch(created));
    return { workbook: next, style: structuredClone(created), created: true, reapplied: 0 };
  if (options.format) style.format = structuredClone(options.format);
  if (options.protection) style.protection = structuredClone(options.protection);
  if (options.category) style.category = options.category;
  mirrorPatch(style);
  const reapplies = reapplyStyle(next, style);
  next = reapplies.workbook;
  const saved = next.cellStyles.find((s) => sameName(s.name, style.name)) as SheetCellStyle;
    style: structuredClone(saved),
    created: false,
    reapplied: reapplies.reapplied,
}

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; unassigned: number; deleted: string } {
  const name = normalizeCellStyleName(options.name);
  if (sameName(name, 'Normal')) throw new Error('The Normal style cannot be deleted');
  const style = findCellStyle(workbook, name);
  if (!style) throw new Error(`Cell style not found: ${name}`);
  const next = structuredClone(workbook);
  next.cellStyles = next.cellStyles.filter((s) => !sameName(s.name, style.name));
  const builtIn = builtInStyle(style.name);
  if (builtIn && !isDeletedBuiltIn(next, builtIn.name)) {
    next.deletedBuiltInCellStyles.push(builtIn.name);
  if (
    (style.builtIn || builtInStyle(style.name)) &&
    !next.deletedBuiltInCellStyles.some((n) => sameName(n, style.name))
  ) {
    next.deletedBuiltInCellStyles.push(style.name);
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
  return { workbook: next, unassigned, deleted: style.name };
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
function borderPatchFromStyleObject(
): SheetFormatPatch['border'] | undefined {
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
  let first: { s?: number; cl?: { rgb?: string } } | undefined;
  for (const [key, name] of BORDER_EDGE_KEYS) {
    edges[name] = true;
    first ??= edge;
  if (!first) return undefined;
    style: BORDER_STYLE_BY_CODE[first.s ?? 1] ?? 'thin',
    ...(first.cl?.rgb ? { color: first.cl.rgb } : {}),
function applyAlignmentPatch(style: Record<string, unknown>, format: SheetCellStyleFormat): void {
  if (typeof style.dockflowHorizontal === 'string') {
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
  for (const [key, name] of BORDER_EDGE_KEYS) {
    edges[name] = true;
  return Object.keys(edges).length ? { edges, style: borderStyle, color: borderColor } : undefined;
function applyAlignmentPatch(style: Record<string, unknown>, patch: SheetFormatPatch): void {
  const horizontalByCode: Record<number, SheetFormatPatch['horizontal']> = {
    1: 'left',
    2: 'center',
    3: 'right',
    4: 'justify',
    6: 'distributed',
  if (typeof style.dockflowHorizontal === 'string') {
    patch.horizontal = style.dockflowHorizontal as SheetFormatPatch['horizontal'];
  } else if (typeof style.ht === 'number' && horizontalByCode[style.ht]) {
    patch.horizontal = horizontalByCode[style.ht];
  const verticalByCode: Record<number, SheetFormatPatch['vertical']> = {
    1: 'top',
    2: 'middle',
    3: 'bottom',
  if (typeof style.dockflowVertical === 'string') {
    patch.vertical = style.dockflowVertical as SheetFormatPatch['vertical'];
  } else if (typeof style.vt === 'number' && verticalByCode[style.vt]) {
    patch.vertical = verticalByCode[style.vt];
  if (style.tb === 3) patch.wrap = true;
  if (style.stf) patch.shrinkToFit = true;
  if (typeof style.dockflowIndent === 'number') patch.indent = style.dockflowIndent;
  if (tr?.v) patch.orientation = 'vertical';
  else if (typeof tr?.a === 'number' && tr.a !== 0) patch.orientation = tr.a;
  if (style.td === 2) patch.textDirection = 'rtl';
  if (style.td === 1) patch.textDirection = 'ltr';
}

/** Inverse of the slice-11 style encoding, for new-style-from-selection. */
/** Inverse of slice 11's style encoding, for new-style-from-selection. */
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
  const border = borderPatchFromStyleObject(style);
  applyAlignmentPatch(style, format as SheetFormatPatch);
  applyAlignmentPatch(style, format);
  const n = style.n as { pattern?: string } | undefined;
  if (n?.pattern) format.numberFormat = n.pattern;
  return format;
}

function formatPatchFromStyleObject(style: Record<string, unknown>): SheetFormatPatch {
  return cellStyleFormatFromCellStyle(style) as SheetFormatPatch;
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
  const name = assertValidName(options.name);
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
  const sheetId = findSheetId(next, options.sheetName);
  const sheet = next.sheets[sheetId] as NonNullable<SheetWorkbook['sheets'][string]>;
  const style = mirrored({
    category: 'Custom',
    format: formatPatchFromStyleObject(resolveCellStyle(next, anchor)),
    patch: {},
  });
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
  return { workbook: next, style };
  const next = structuredClone(workbook);
  next.cellStyles.push(mirrorPatch(structuredClone(style)));
  next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, name),
  );
  // The source cells now carry the new style assignment.
  const nextSheet = findSheet(next, options.sheetName);
  next.cellStyleAssignments[nextSheet.id] ??= {};
  const assignments = next.cellStyleAssignments[nextSheet.id] as Record<string, string>;
  const area = (parsed.endRow - parsed.startRow + 1) * (parsed.endColumn - parsed.startColumn + 1);
  if (area <= MAX_STYLE_CELLS) {
    for (let row = parsed.startRow; row <= parsed.endRow; row++) {
      for (let column = parsed.startColumn; column <= parsed.endColumn; column++) {
        assignments[`${row},${column}`] = name;
      }
  } else {
    assignments[`${parsed.startRow},${parsed.startColumn}`] = name;
    for (const [rowKey, rowData] of Object.entries(nextSheet.cellData)) {
      const row = Number(rowKey);
      if (row < parsed.startRow || row > parsed.endRow) continue;
      for (const columnKey of Object.keys(rowData)) {
        const column = Number(columnKey);
        if (column < parsed.startColumn || column > parsed.endColumn) continue;
  return { workbook: next, style: mirrorPatch(style) };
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
        incoming.push(structuredClone(builtIn));
        incomingNames.add(assigned.toLowerCase());
  return incoming;
}

export type MergeCellStylesConflict = 'skip' | 'overwrite' | 'rename';

export interface MergeCellStylesOutcome {
  name: string;
  action: 'added' | 'skipped' | 'overwritten' | 'renamed';
  finalName?: string;
}

interface MergeReport {
  outcomes: MergeCellStylesOutcome[];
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
}

/** Source definitions plus built-ins its assignments reference. */
function incomingStyles(source: SheetWorkbook): SheetCellStyle[] {
function incomingMergeStyles(source: SheetWorkbook): SheetCellStyle[] {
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
    source?: SheetWorkbook;
    sourceWorkbook?: SheetWorkbook;
    onConflict?: MergeCellStylesConflict;
    overwrite?: boolean;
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
  if (!source) throw new Error('mergeCellStyles requires a source workbook');
  const incoming = incomingMergeStyles(source);
  const outcomes: MergeCellStylesOutcome[] = [];
  const added: string[] = [];
  const skipped: string[] = [];
  const overwritten: string[] = [];
  const renamed: { from: string; to: string }[] = [];
  for (const style of incoming) {
    if (!isValidCellStyleName(style.name)) {
      outcomes.push({ name: style.name, action: 'skipped' });
      skipped.push(style.name);
      continue;
    const conflict = findCellStyle(next, style.name);
    if (!conflict) {
        outcomes.push({ name: style.name, action: 'skipped' });
        skipped.push(style.name);
        continue;
      materialise(next, { ...structuredClone(style), category: style.category ?? 'Custom' });
      outcomes.push({ name: style.name, action: 'added' });
      added.push(style.name);
    if (onConflict === 'skip') {
    if (onConflict === 'overwrite') {
      const stored = materialise(next, {
        ...structuredClone(style),
        builtIn: conflict.builtIn,
      });
      stored.format = structuredClone(style.format ?? style.patch ?? {});
      stored.patch = structuredClone(stored.format) as Record<string, unknown>;
      stored.protection = style.protection ? structuredClone(style.protection) : undefined;
      stored.category = style.category ?? conflict.category;
      reapplyToAssigned(next, stored);
      outcomes.push({ name: style.name, action: 'overwritten' });
      overwritten.push(conflict.name);
    const finalName = uniquifiedName(next, style.name);
    materialise(next, {
      ...structuredClone(style),
      name: finalName,
      builtIn: undefined,
      category: style.category ?? 'Custom',
    });
    outcomes.push({ name: style.name, action: 'renamed', finalName });
    renamed.push({ from: style.name, to: finalName });
  return { workbook: next, outcomes, added, skipped, overwritten, renamed };
  const onConflict = options.onConflict ?? 'skip';
  let next = structuredClone(workbook);
  const incoming = incomingStyles(source);
  const outcomes: {
    name: string;
    action: 'added' | 'skipped' | 'overwritten' | 'renamed';
    finalName?: string;
  }[] = [];
      next.cellStyles.push(mirrorPatch(structuredClone(style)));
      next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
        (deleted) => !sameName(deleted, style.name),
      );
      const existing = next.cellStyles.find((s) => sameName(s.name, style.name));
      if (existing) {
        existing.format = structuredClone(effectiveFormat(style));
        if (style.protection) existing.protection = structuredClone(style.protection);
        else delete existing.protection;
        if (style.category) existing.category = style.category;
        mirrorPatch(existing);
      } else {
        next.cellStyles.push(mirrorPatch(structuredClone(style)));
      const saved = next.cellStyles.find((s) => sameName(s.name, style.name)) as SheetCellStyle;
      next = reapplyStyle(next, saved).workbook;
    let suffix = 2;
    let finalName = `${style.name} ${suffix}`;
    while (findCellStyle(next, finalName)) {
      suffix++;
      finalName = `${style.name} ${suffix}`;
    next.cellStyles.push(
      mirrorPatch({ ...structuredClone(style), name: finalName, builtIn: undefined }),
    );
  return {
    workbook: next,
    outcomes,
    added: outcomes.filter((o) => o.action === 'added').map((o) => o.name),
    skipped: outcomes.filter((o) => o.action === 'skipped').map((o) => o.name),
    overwritten: outcomes.filter((o) => o.action === 'overwritten').map((o) => o.name),
    renamed: outcomes
      .filter((o) => o.action === 'renamed')
      .map((o) => ({ from: o.name, to: o.finalName ?? o.name })),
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
  return mirrorPatch({ name, builtIn: true, category, format, protection });
 * Slice-15 built-in catalogue list. The gallery catalogue
 * (cellStyleCatalogue) uses sheet-cell-style-catalogue; names only in
 * this list (e.g. `Accent1 20%`) still resolve through findCellStyle,
 * applyCellStyle and listCellStyles.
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
    builtin('Calculation', 'Data and Model', {
      bold: true,
      fontColor: '#fa7d00',
      fillColor: '#f2f2f2',
    builtin('Check Cell', 'Data and Model', {
      fontColor: '#ffffff',
      fillColor: '#a5a5a5',
      border: { preset: 'all', style: 'double', color: '#3f3f3f' },
    builtin('Linked Cell', 'Data and Model', {
      underline: 'single',
    builtin('Explanatory Text', 'Data and Model', { italic: true, fontColor: '#7f7f7f' }),
    builtin('Note', 'Data and Model', {
      fillColor: '#ffffcc',
      border: { preset: 'all', style: 'thin', color: '#bfbfbf' },
    builtin('Output', 'Data and Model', {
      fontColor: '#3f3f3f',
    builtin('Warning Text', 'Data and Model', { fontColor: '#ff0000' }),
    builtin('Heading 1', 'Titles and Headings', {
      fontSize: 15,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'medium', color: '#4472c4' },
    builtin('Heading 2', 'Titles and Headings', {
      fontSize: 13,
      border: { preset: 'bottom', style: 'thin', color: '#b4c6e7' },
    builtin('Heading 3', 'Titles and Headings', {
    builtin('Heading 4', 'Titles and Headings', {
      italic: true,
    builtin('Title', 'Titles and Headings', { fontSize: 18, fontColor: '#44546a' }),
    builtin('Total', 'Titles and Headings', {
      border: {
        edges: { top: true, bottom: true },
        style: 'thin',
        color: '#44546a',
      },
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
/** Gallery list: catalogue built-ins (minus tombstones, overridden by
 * materialised defs) + slice-15-only built-ins + customs. */
export function listCellStyles(workbook: SheetWorkbook): SheetCellStyle[] {
  const out: SheetCellStyle[] = cellStyleCatalogue(workbook).styles.map(
    ({ assigned: _assigned, ...style }) => style,
  );
  const seen = new Set(out.map((style) => style.name.toLowerCase()));
  for (const style of builtinCellStyles()) {
    if (seen.has(style.name.toLowerCase())) continue;
    if (isDeletedBuiltIn(workbook, style.name)) continue;
    seen.add(style.name.toLowerCase());
    out.push(style);
  return out;
function uniquifiedName(workbook: SheetWorkbook, base: string): string {
  const taken = new Set(listCellStyles(workbook).map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
/** Duplicate a style under a uniquified name (`Mine Copy`, `Mine Copy 2`). */
export function duplicateCellStyle(
  options: { sourceName: string; name?: string },
): { workbook: SheetWorkbook; name: string; style: SheetCellStyle } {
  const source = findCellStyle(workbook, normalizeCellStyleName(options.sourceName));
  if (!source) throw new Error(`Cell style not found: ${options.sourceName}`);
  const base = options.name ? normalizeCellStyleName(options.name) : `${source.name} Copy`;
  const name = uniquifiedName(next, base);
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  const copy = mirrorPatch({
    name,
    category: source.category ?? 'Custom',
    format: structuredClone(effectiveFormat(source)),
    protection: structuredClone(source.protection),
  next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, name),
  return { workbook: next, name, style: structuredClone(copy) };
