import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { cellAt } from '@dockflow/lib/sheet/sheet-sort-filter-cell-at';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { setCell } from '@dockflow/lib/sheet/sheet-sort-filter-set-cell';

export function removeDuplicates(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    columns?: number[] | undefined;
    hasHeaders?: boolean | undefined;
  },
): { workbook: SheetWorkbook; removed: number; remaining: number } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook, removed: 0, remaining: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const firstData = range.startRow + (options.hasHeaders ? 1 : 0);
  const columns =
    options.columns && options.columns.length > 0
      ? options.columns.map((c) => range.startColumn + c)
      : Array.from(
          { length: range.endColumn - range.startColumn + 1 },
          (_, i) => range.startColumn + i,
        );
  const seen = new Set<string>();
  const keep: number[] = [];
  for (let r = firstData; r <= range.endRow; r++) {
    const key = columns.map((c) => String(cellAt(sheet, r, c)?.v ?? '')).join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    keep.push(r);
  }
  const rows = keep.map((r) =>
    Array.from({ length: range.endColumn - range.startColumn + 1 }, (_, i) =>
      cellAt(sheet, r, range.startColumn + i),
    ),
  );
  for (let r = firstData; r <= range.endRow; r++) {
    const row = rows[r - firstData];
    for (let c = range.startColumn; c <= range.endColumn; c++)
      setCell(sheet, r, c, row?.[c - range.startColumn]);
  }
  return {
    workbook: next,
    removed: range.endRow - firstData + 1 - keep.length,
    remaining: keep.length,
  };
}
