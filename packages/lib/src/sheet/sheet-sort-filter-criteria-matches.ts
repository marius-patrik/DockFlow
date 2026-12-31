import type { SheetCell, SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { SheetFilterCriteria } from '@dockflow/lib/sheet/sheet-sort-filter';
import { cellAt } from '@dockflow/lib/sheet/sheet-sort-filter-cell-at';
import { colorOf } from '@dockflow/lib/sheet/sheet-sort-filter-color-of';
import { isBlank } from '@dockflow/lib/sheet/sheet-sort-filter-is-blank';

export function criteriaMatches(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  row: number,
  criteria: SheetFilterCriteria,
  columnCells: SheetCell[],
): boolean {
  const cell = cellAt(sheet, row, criteria.column);
  const v = cell?.v;
  const text = String(v ?? '').toLowerCase();
  const needle = String(criteria.value ?? '').toLowerCase();
  switch (criteria.kind) {
    case 'blanks':
      return isBlank(cell);
    case 'nonBlanks':
      return !isBlank(cell);
    case 'values':
      return (criteria.values ?? []).some(
        (x) => String(x).toLowerCase() === text && typeof x === typeof v,
      );
    case 'contains':
      return text.includes(needle);
    case 'beginsWith':
      return text.startsWith(needle);
    case 'endsWith':
      return text.endsWith(needle);
    case 'equals':
      return text === needle;
    case 'notEquals':
      return text !== needle;
    case 'greaterThan':
      return typeof v === 'number' && v > Number(criteria.value);
    case 'lessThan':
      return typeof v === 'number' && v < Number(criteria.value);
    case 'between':
      return typeof v === 'number' && v >= Number(criteria.value) && v <= Number(criteria.value2);
    case 'top10': {
      if (typeof v !== 'number') return false;
      const nums = columnCells
        .map((c) => c.v)
        .filter((x): x is number => typeof x === 'number')
        .sort((a, b) => b - a);
      const n = Math.max(1, Math.min(500, Number(criteria.value ?? 10)));
      const threshold = nums[Math.min(n, nums.length) - 1];
      return threshold !== undefined && v >= threshold;
    }
    case 'aboveAverage':
    case 'belowAverage': {
      if (typeof v !== 'number') return false;
      const nums = columnCells.map((c) => c.v).filter((x): x is number => typeof x === 'number');
      if (nums.length === 0) return false;
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      return criteria.kind === 'aboveAverage' ? v > avg : v < avg;
    }
    case 'cellColor':
      return colorOf(workbook, cell, 'cellColor') === needle;
    default:
      return true;
  }
}
