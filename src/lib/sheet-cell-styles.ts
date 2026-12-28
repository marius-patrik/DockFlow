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
  copy.patch = structuredClone(copy.format ?? {});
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
    format: (style.format ?? style.patch ?? {}) as SheetFormatPatch,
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
      format: structuredClone(options.format ?? source.format ?? source.patch ?? {}),
    };
    copy.patch = structuredClone(copy.format ?? {});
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
    created.patch = structuredClone(created.format ?? {});
    if (options.protection) created.protection = structuredClone(options.protection);
    next.cellStyles.push(created);
    next.deletedBuiltInCellStyles = next.deletedBuiltInCellStyles.filter(
      (deleted) => !sameName(deleted, name),
    );
    return { workbook: next, style: structuredClone(created), reapplied: 0 };
  }
  if (options.format) {
    style.format = structuredClone(options.format);
    style.patch = structuredClone(options.format);
  }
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
  const style: SheetCellStyle = {
    name,
    category: 'custom',
    format: cellStyleFormatFromCellStyle(raw ?? {}),
    protection: options.protection ?? { locked: true },
  };
  style.patch = structuredClone(style.format ?? {});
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
        existing.format = structuredClone(style.format ?? style.patch ?? {});
        existing.patch = structuredClone(existing.format);
        if (style.protection) existing.protection = structuredClone(style.protection);
        else delete existing.protection;
      } else {
        const copy = structuredClone(style);
        copy.format ??= structuredClone(copy.patch ?? {});
        copy.patch ??= structuredClone(copy.format);
        next.cellStyles.push(copy);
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
