import type {
  SheetFindHit,
  SheetFindOptions,
} from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { cellRef } from './cell-ref';
import { cellText } from './sheet-find-replace-cell-text';
import { locatedCells } from './sheet-find-replace-located-cells';
import { wildcardSource } from './wildcard-source';

function matcher(options: SheetFindOptions): RegExp {
  const source = wildcardSource(options.query);
  return new RegExp(options.entireCell ? `^${source}$` : source, options.matchCase ? '' : 'i');
}

export function findInWorkbook(workbook: SheetWorkbook, options: SheetFindOptions): SheetFindHit[] {
  if (!options.query) return [];
  const re = matcher(options);
  const lookIn = options.lookIn ?? 'values';
  const hits: SheetFindHit[] = [];
  for (const { sheet, row, column, cell } of locatedCells(workbook, options.sheetName)) {
    const text = cellText(cell, lookIn);
    if (text === null || !re.test(text)) continue;
    hits.push({
      sheet: sheet.name,
      ref: cellRef(row, column),
      row,
      column,
      text,
      formula: Boolean(cell.f),
    });
  }
  const sheetRank = new Map(workbook.sheetOrder.map((id, i) => [workbook.sheets[id]?.name, i]));
  hits.sort((a, b) => {
    const bySheet = (sheetRank.get(a.sheet) ?? 0) - (sheetRank.get(b.sheet) ?? 0);
    if (bySheet !== 0) return bySheet;
    return options.searchBy === 'columns'
      ? a.column - b.column || a.row - b.row
      : a.row - b.row || a.column - b.column;
  });
  return hits.slice(0, options.limit ?? 5000);
}
