import type { SheetTable, SheetWorksheet } from '../sheet-model';
import { a1Range } from './a1-range';
import type { TableItem } from './part-01';
import { sameName } from './same-name';
import { splitSpec } from './split-spec';
import { unescapeColumnName } from './unescape-column-name';
import { unwrapBracket } from './unwrap-bracket';

export function resolveSpec(
  sheet: SheetWorksheet,
  table: SheetTable,
  inner: string,
  currentRow: number | undefined,
): string {
  const fail = (): never => {
    throw new Error('#REF!');
  };
  let item: TableItem = 'data';
  let columnFrom: string | undefined;
  let columnTo: string | undefined;
  const spec = inner.trim();
  const parseItem = (raw: string): TableItem | null => {
    const value = unwrapBracket(raw).trim().toLowerCase();
    if (value === '#all') return 'all';
    if (value === '#data') return 'data';
    if (value === '#headers') return 'headers';
    if (value === '#totals') return 'totals';
    if (value === '#this row' || value === '@') return 'thisRow';
    return null;
  };
  if (spec.startsWith('@') && !spec.startsWith('@[')) {
    item = 'thisRow';
    columnFrom = unescapeColumnName(spec.slice(1));
  } else if (spec.startsWith('@[')) {
    item = 'thisRow';
    columnFrom = unescapeColumnName(unwrapBracket(spec.slice(1)));
  } else if (spec.startsWith('[')) {
    const { parts, separator } = splitSpec(spec);
    if (separator === ':') {
      columnFrom = unescapeColumnName(unwrapBracket(parts[0] as string));
      columnTo = unescapeColumnName(unwrapBracket(parts[1] as string));
    } else {
      for (const part of parts) {
        const parsedItem = parseItem(part);
        if (parsedItem) {
          item = parsedItem;
          continue;
        }
        const value = unwrapBracket(part);
        if (value.startsWith('@')) {
          item = 'thisRow';
          const rest = value.slice(1).trim();
          if (rest) columnFrom = unescapeColumnName(unwrapBracket(rest));
        } else if (columnFrom === undefined) {
          columnFrom = unescapeColumnName(value);
        } else {
          columnTo = unescapeColumnName(value);
        }
      }
    }
  } else {
    const parsedItem = parseItem(spec);
    if (parsedItem) item = parsedItem;
    else columnFrom = unescapeColumnName(spec);
  }
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  let startRow: number;
  let endRow: number;
  switch (item as TableItem) {
    case 'all':
      startRow = table.range.startRow;
      endRow = table.range.endRow;
      break;
    case 'headers':
      if (!table.headerRow) fail();
      startRow = endRow = table.range.startRow;
      break;
    case 'totals':
      if (!table.totalRow) fail();
      startRow = endRow = table.range.endRow;
      break;
    case 'thisRow':
      if (
        currentRow === undefined ||
        currentRow < table.range.startRow ||
        currentRow > table.range.endRow
      ) {
        fail();
      }
      startRow = endRow = currentRow as number;
      break;
    default:
      startRow = dataStart;
      endRow = dataEnd;
  }
  let startColumn = table.range.startColumn;
  let endColumn = table.range.endColumn;
  if (columnFrom !== undefined) {
    const from = table.columns.findIndex((c) => sameName(c.name, columnFrom as string));
    if (from < 0) fail();
    const to = columnTo
      ? table.columns.findIndex((c) => sameName(c.name, columnTo as string))
      : from;
    if (to < 0) fail();
    startColumn = table.range.startColumn + Math.min(from, to);
    endColumn = table.range.startColumn + Math.max(from, to);
  }
  return a1Range(sheet.name, { startRow, endRow, startColumn, endColumn });
}
