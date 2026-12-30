import type { SheetSeriesDateUnit, SheetSeriesType } from '@dockflow/plugin-sheet/functions/sheet-clipboard';
import { cellAt } from './sheet-clipboard-cell-at';
import { clone } from './sheet-clipboard-clone';
import { numberFormatStyle } from './sheet-clipboard-number-format-style';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { setCell } from './sheet-clipboard-set-cell';
import { type SheetCell, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Excel 1900 date system serial for a UTC date. */
function dateToSerial(date: Date): number {
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((date.getTime() - epoch) / 86_400_000);
}

function serialToDate(serial: number): Date {
  return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
}

function addDateUnit(serial: number, unit: SheetSeriesDateUnit, step: number): number {
  const date = serialToDate(serial);
  if (unit === 'day') return serial + step;
  if (unit === 'weekday') {
    let remaining = Math.abs(step);
    const direction = step < 0 ? -1 : 1;
    let current = serial;
    while (remaining > 0) {
      current += direction;
      const day = serialToDate(current).getUTCDay();
      if (day !== 0 && day !== 6) remaining -= 1;
    }
    return current;
  }
  if (unit === 'month') date.setUTCMonth(date.getUTCMonth() + step);
  else date.setUTCFullYear(date.getUTCFullYear() + step);
  return dateToSerial(date);
}

export function seriesFill(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    type: SheetSeriesType;
    step?: number | undefined;
    stop?: number | undefined;
    dateUnit?: SheetSeriesDateUnit | undefined;
  },
): { workbook: SheetWorkbook; filled: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  const step = options.step ?? 1;
  const vertical = range.endRow - range.startRow >= range.endColumn - range.startColumn;
  const length = vertical
    ? range.endRow - range.startRow + 1
    : range.endColumn - range.startColumn + 1;
  const at = (index: number) =>
    vertical
      ? { row: range.startRow + index, column: range.startColumn }
      : { row: range.startRow, column: range.startColumn + index };
  const first = at(0);
  const startCell = cellAt(sheet, first.row, first.column);
  if (typeof startCell?.v !== 'number') {
    throw new Error('Series start cell must contain a number');
  }
  let value = startCell.v;
  let filled = 0;
  for (let index = 1; index < length; index++) {
    value =
      options.type === 'linear'
        ? startCell.v + step * index
        : options.type === 'growth'
          ? startCell.v * step ** index
          : addDateUnit(value, options.dateUnit ?? 'day', step);
    if (options.stop !== undefined && (step >= 0 ? value > options.stop : value < options.stop)) {
      break;
    }
    const target = at(index);
    const cell: SheetCell = { v: value, t: 2 };
    if (options.type === 'date') {
      const style = numberFormatStyle(next, startCell);
      cell.s = style ?? { n: { pattern: 'yyyy-mm-dd' } };
    } else if (startCell.s) {
      cell.s = structuredClone(startCell.s);
    }
    setCell(sheet, target.row, target.column, cell);
    filled += 1;
  }
  return { workbook: next, filled };
}
