import { compareCells } from '@dockflow/lib/sheet/compare-cells';
import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetCell, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import {
  MONTH_LIST,
  type SheetSortLevel,
  type SortOptions,
  WEEKDAY_LIST,
} from '@dockflow/lib/sheet/sheet-sort-filter';
import { cellAt } from '@dockflow/lib/sheet/sheet-sort-filter-cell-at';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { colorOf } from '@dockflow/lib/sheet/sheet-sort-filter-color-of';
import { isBlank } from '@dockflow/lib/sheet/sheet-sort-filter-is-blank';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { setCell } from '@dockflow/lib/sheet/sheet-sort-filter-set-cell';

function resolveList(
  workbook: SheetWorkbook,
  customList: string | string[] | undefined,
): string[] | null {
  if (!customList) return null;
  if (Array.isArray(customList)) return customList;
  if (customList === 'weekdays') return WEEKDAY_LIST;
  if (customList === 'months') return MONTH_LIST;
  const found = workbook.customLists.find((l) => l[0] === customList);
  // Stored form is [name, ...entries]; the name is not a sort entry.
  return found ? found.slice(1) : null;
}

function levelCompare(
  workbook: SheetWorkbook,
  level: SheetSortLevel,
  a: SheetCell | undefined,
  b: SheetCell | undefined,
  caseSensitive: boolean,
): number {
  // Blanks always last, either direction (Excel rule).
  const blankA = isBlank(a);
  const blankB = isBlank(b);
  if (blankA !== blankB) return blankA ? 1 : -1;
  if (blankA) return 0;
  const dir = level.order === 'desc' ? -1 : 1;
  if (level.sortBy === 'cellColor' || level.sortBy === 'fontColor') {
    const ca = colorOf(workbook, a, level.sortBy);
    const cb = colorOf(workbook, b, level.sortBy);
    const want = (level.color ?? '').toLowerCase();
    if (want) {
      const hitA = ca === want;
      const hitB = cb === want;
      if (hitA !== hitB) return (hitA ? -1 : 1) * dir;
    }
    if (ca !== cb) return (ca < cb ? -1 : 1) * dir;
    return 0;
  }
  const list = resolveList(workbook, level.customList);
  if (list) {
    const lower = list.map((x) => x.toLowerCase());
    const ia = lower.indexOf(String(a?.v ?? '').toLowerCase());
    const ib = lower.indexOf(String(b?.v ?? '').toLowerCase());
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return (ia - ib) * dir;
    }
  }
  return compareCells(a, b, caseSensitive) * dir;
}

export function sortRange(
  workbook: SheetWorkbook,
  options: SortOptions,
): { workbook: SheetWorkbook; sorted: number } {
  const range = parseA1Range(options.range);
  if (!range || options.levels.length === 0) return { workbook, sorted: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const leftToRight = options.orientation === 'leftToRight';
  const start = (leftToRight ? range.startColumn : range.startRow) + (options.hasHeaders ? 1 : 0);
  const end = leftToRight ? range.endColumn : range.endRow;
  const lines: number[] = [];
  for (let i = start; i <= end; i++) lines.push(i);
  const keyCell = (line: number, level: SheetSortLevel) =>
    leftToRight
      ? cellAt(sheet, range.startRow + level.index, line)
      : cellAt(sheet, line, range.startColumn + level.index);
  const sortedLines = [...lines].sort((x, y) => {
    for (const level of options.levels) {
      const c = levelCompare(
        next,
        level,
        keyCell(x, level),
        keyCell(y, level),
        options.caseSensitive ?? false,
      );
      if (c !== 0) return c;
    }
    return x - y;
  });
  // Snapshot the block, then write lines back in sorted order.
  const block = new Map<string, SheetCell | undefined>();
  for (let r = range.startRow; r <= range.endRow; r++)
    for (let c = range.startColumn; c <= range.endColumn; c++)
      block.set(`${r},${c}`, cellAt(sheet, r, c));
  sortedLines.forEach((source, i) => {
    const target = lines[i] as number;
    if (leftToRight) {
      for (let r = range.startRow; r <= range.endRow; r++)
        setCell(sheet, r, target, block.get(`${r},${source}`));
    } else {
      for (let c = range.startColumn; c <= range.endColumn; c++)
        setCell(sheet, target, c, block.get(`${source},${c}`));
    }
  });
  return { workbook: next, sorted: lines.length };
}
