import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseA1Range } from './parse-a1-range';
import { cellAt } from './sheet-sort-filter-cell-at';
import { clone } from './sheet-sort-filter-clone';
import { pickSheet } from './sheet-sort-filter-pick-sheet';
import { setCell } from './sheet-sort-filter-set-cell';

function wildcardMatch(pattern: string, text: string): boolean {
  const regex = new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')}$`,
    'i',
  );
  return regex.test(text);
}

function advancedCellMatches(cell: SheetCell | undefined, criterion: string): boolean {
  const trimmed = criterion.trim();
  if (trimmed === '') return true;
  const op = /^(>=|<=|<>|>|<|=)(.*)$/.exec(trimmed);
  const v = cell?.v;
  if (op) {
    const [, operator, raw] = op as unknown as [string, string, string];
    const num = Number(raw);
    if (typeof v === 'number' && raw.trim() !== '' && !Number.isNaN(num)) {
      switch (operator) {
        case '>=':
          return v >= num;
        case '<=':
          return v <= num;
        case '>':
          return v > num;
        case '<':
          return v < num;
        case '<>':
          return v !== num;
        default:
          return v === num;
      }
    }
    const text = String(v ?? '');
    switch (operator) {
      case '<>':
        return !wildcardMatch(raw, text);
      case '=':
        return wildcardMatch(raw, text);
      case '>':
        return text.toLowerCase() > raw.toLowerCase();
      case '<':
        return text.toLowerCase() < raw.toLowerCase();
      case '>=':
        return text.toLowerCase() >= raw.toLowerCase();
      default:
        return text.toLowerCase() <= raw.toLowerCase();
    }
  }
  if (typeof v === 'number' && !Number.isNaN(Number(trimmed))) return v === Number(trimmed);
  return wildcardMatch(trimmed, String(v ?? ''));
}

export function advancedFilter(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    listRange: string;
    criteriaRange: string;
    copyTo?: string | undefined;
    uniqueOnly?: boolean | undefined;
  },
): { workbook: SheetWorkbook; matched: number } {
  const list = parseA1Range(options.listRange);
  const criteria = parseA1Range(options.criteriaRange);
  if (!list || !criteria) return { workbook, matched: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const headers = new Map<string, number>();
  for (let c = list.startColumn; c <= list.endColumn; c++) {
    const name = String(cellAt(sheet, list.startRow, c)?.v ?? '').toLowerCase();
    if (name) headers.set(name, c);
  }
  const criteriaColumns: { listColumn: number; criteriaColumn: number }[] = [];
  for (let c = criteria.startColumn; c <= criteria.endColumn; c++) {
    const name = String(cellAt(sheet, criteria.startRow, c)?.v ?? '').toLowerCase();
    const listColumn = headers.get(name);
    if (listColumn !== undefined) criteriaColumns.push({ listColumn, criteriaColumn: c });
  }
  const matchedRows: number[] = [];
  const seen = new Set<string>();
  for (let r = list.startRow + 1; r <= list.endRow; r++) {
    const rowMatches =
      criteriaColumns.length === 0 ||
      Array.from(
        { length: criteria.endRow - criteria.startRow },
        (_, i) => criteria.startRow + 1 + i,
      ).some((cr) =>
        criteriaColumns.every(({ listColumn, criteriaColumn }) =>
          advancedCellMatches(
            cellAt(sheet, r, listColumn),
            String(cellAt(sheet, cr, criteriaColumn)?.v ?? ''),
          ),
        ),
      );
    if (!rowMatches) continue;
    if (options.uniqueOnly) {
      const key = Array.from({ length: list.endColumn - list.startColumn + 1 }, (_, i) =>
        String(cellAt(sheet, r, list.startColumn + i)?.v ?? ''),
      ).join('\u0000');
      if (seen.has(key)) continue;
      seen.add(key);
    }
    matchedRows.push(r);
  }
  const copyTo = options.copyTo ? parseA1Range(options.copyTo) : null;
  if (copyTo) {
    for (let c = list.startColumn; c <= list.endColumn; c++)
      setCell(
        sheet,
        copyTo.startRow,
        copyTo.startColumn + (c - list.startColumn),
        cellAt(sheet, list.startRow, c),
      );
    matchedRows.forEach((r, i) => {
      for (let c = list.startColumn; c <= list.endColumn; c++)
        setCell(
          sheet,
          copyTo.startRow + 1 + i,
          copyTo.startColumn + (c - list.startColumn),
          cellAt(sheet, r, c),
        );
    });
  } else {
    const matchedSet = new Set(matchedRows);
    for (let r = list.startRow + 1; r <= list.endRow; r++) {
      sheet.rowData[String(r)] ??= {};
      const rowData = sheet.rowData[String(r)] as { h?: number; hd?: number };
      if (matchedSet.has(r)) delete rowData.hd;
      else rowData.hd = 1;
      if (Object.keys(rowData).length === 0) delete sheet.rowData[String(r)];
    }
  }
  return { workbook: next, matched: matchedRows.length };
}
