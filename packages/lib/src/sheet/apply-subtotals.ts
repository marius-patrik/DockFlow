import { insertRows } from '@dockflow/lib/sheet/insert-rows';
import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import { removeSubtotals } from '@dockflow/lib/sheet/remove-subtotals';
import type { SheetRange } from '@dockflow/lib/sheet/sheet-a1-range';
import {
  columnIndex,
  columnLetters,
  type SheetWorkbook,
  type SheetWorksheet,
} from '@dockflow/lib/sheet/sheet-model';
import { SUBTOTAL_CODES, type SubtotalOptions } from '@dockflow/lib/sheet/sheet-outline';
import { applyHidden } from '@dockflow/lib/sheet/sheet-outline-apply-hidden';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-outline-require-range';

/* ------------------------------------------------------------------ */

function cellValue(sheet: SheetWorksheet, row: number, column: number): unknown {
  return sheet.cellData[String(row)]?.[String(column)]?.v ?? null;
}

function resolveColumn(sheet: SheetWorksheet, range: SheetRange, input: string | number): number {
  if (typeof input === 'number') return input;
  const trimmed = input.trim();
  // Header names win over column letters ("Qty" is a header, not QTY).
  for (let c = range.startColumn; c <= range.endColumn; c++) {
    if (String(cellValue(sheet, range.startRow, c) ?? '').toLowerCase() === trimmed.toLowerCase())
      return c;
  }
  if (/^[A-Za-z]{1,3}$/.test(trimmed)) return columnIndex(trimmed);
  throw new Error(`Column not found: ${input}`);
}

export function applySubtotals(workbook: SheetWorkbook, options: SubtotalOptions) {
  const fn = options.fn ?? 'sum';
  const code = SUBTOTAL_CODES[fn];
  let next = clone(workbook);
  let sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  if (range.endRow <= range.startRow) throw new Error('Subtotal range needs data rows');
  const groupColumn = resolveColumn(sheet, range, options.groupByColumn);
  const valueColumns = options.columns.map((c) => resolveColumn(sheet, range, c));
  if (valueColumns.length === 0) throw new Error('Choose at least one subtotal column');
  const summaryBelow = options.summaryBelow ?? sheet.outline.summaryBelow;

  if (options.replace ?? true) {
    const removed = removeSubtotals(next, {
      sheetName: sheet.name,
      range: options.range,
    });
    if (removed.removed > 0) {
      next = removed.workbook;
      sheet = pickSheet(next, options.sheetName);
    }
  }

  // Contiguous runs of equal key values in the data rows.
  const runs: { key: unknown; start: number; end: number }[] = [];
  for (let row = range.startRow + 1; row <= range.endRow; row++) {
    const key = cellValue(sheet, row, groupColumn);
    const last = runs[runs.length - 1];
    if (last && String(last.key ?? '') === String(key ?? '')) last.end = row;
    else runs.push({ key, start: row, end: row });
  }

  // Insert subtotal rows bottom-up so earlier indexes stay valid.
  // Each insertion shifts the runs below it; track the offset instead
  // by processing in reverse and recording final positions.
  const inserted: { run: (typeof runs)[number]; subtotalRow: number; shift: number }[] = [];
  let shift = 0;
  const ordered = summaryBelow ? [...runs].reverse() : [...runs].reverse();
  for (const run of ordered) {
    const at = summaryBelow ? run.end + 1 : run.start;
    next = insertRows(next, { sheetName: sheet.name, range: `A${at + 1}:A${at + 1}` }).workbook;
    inserted.push({ run, subtotalRow: at, shift });
    shift += 1;
  }
  // Grand total row.
  const grandAt = summaryBelow ? range.endRow + runs.length + 1 : range.startRow + 1;
  next = insertRows(next, {
    sheetName: sheet.name,
    range: `A${grandAt + 1}:A${grandAt + 1}`,
  }).workbook;
  sheet = pickSheet(next, options.sheetName);
  sheet.outline.summaryBelow = summaryBelow;

  const labelColumn = range.startColumn;
  const writeRow = (
    row: number,
    label: string,
    detailStart: number,
    detailEnd: number,
    bold: boolean,
  ) => {
    sheet.cellData[String(row)] ??= {};
    const cols = sheet.cellData[String(row)] as Record<
      string,
      { v?: unknown; f?: string; s?: unknown }
    >;
    cols[String(labelColumn)] = { v: label, ...(bold ? { s: { bl: 1 } } : {}) };
    for (const column of valueColumns) {
      const letters = columnLetters(column);
      cols[String(column)] = {
        f: `=SUBTOTAL(${code},${letters}${detailStart + 1}:${letters}${detailEnd + 1})`,
        ...(bold ? { s: { bl: 1 } } : {}),
      };
    }
  };

  // Final positions: a run's detail rows shift by insertions above it.
  const breaks: number[] = [];
  for (const { run } of inserted) {
    const above = inserted.filter((entry) =>
      summaryBelow ? entry.run.end < run.start : entry.run.start < run.start || entry.run === run,
    ).length;
    const grandAbove = summaryBelow ? 0 : 1;
    const detailStart = run.start + above + grandAbove;
    const detailEnd = run.end + above + grandAbove;
    const subtotalRow = summaryBelow ? detailEnd + 1 : detailStart - 1;
    writeRow(subtotalRow, `${String(run.key ?? '')} Total`, detailStart, detailEnd, false);
    for (let r = detailStart; r <= detailEnd; r++) sheet.outline.rowLevels[String(r)] = 2;
    sheet.outline.rowLevels[String(subtotalRow)] = 1;
    if (options.pageBreakBetween && run !== runs[runs.length - 1]) {
      breaks.push(summaryBelow ? subtotalRow + 1 : subtotalRow);
    }
  }
  const dataStart = range.startRow + 1 + (summaryBelow ? 0 : runs.length + 1);
  const dataEnd = range.endRow + runs.length + (summaryBelow ? 0 : 1);
  writeRow(grandAt, 'Grand Total', dataStart, dataEnd, true);
  sheet.outline.rowBreaks = [...new Set([...sheet.outline.rowBreaks, ...breaks])].sort(
    (a, b) => a - b,
  );
  applyHidden(sheet);
  return {
    workbook: next,
    groups: runs.length,
    info: outlineInfo(next, options),
  };
}
