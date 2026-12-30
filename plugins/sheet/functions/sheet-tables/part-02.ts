import type { SheetTable, SheetWorkbook, SheetWorksheet } from '../sheet-model';
import type { TableItem } from './part-01';
import {
  a1Range,
  allTables,
  readBracket,
  sameName,
  splitSpec,
  unescapeColumnName,
  unwrapBracket,
} from './part-01';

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

/**
 * Expand structured references (`Table[Column]`, `Table[@Column]`,
 * `Table[#Totals]`, `[@Column]`, bare `Table`) to sheet-qualified A1
 * ranges for the calc parser. Throws Error('#REF!') on unknown
 * table/column. String literals are left untouched.
 */
export function expandStructuredReferences(
  formula: string,
  workbook: SheetWorkbook,
  sheetId: string,
  currentRow?: number,
): string {
  if (!formula.includes('[') && !allTables(workbook).length) return formula;
  const tables = allTables(workbook);
  if (!tables.length) return formula;
  const currentSheet = workbook.sheets[sheetId];
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      let j = i + 1;
      while (j < formula.length) {
        if (formula[j] === '"') {
          if (formula[j + 1] === '"') j += 2;
          else break;
        } else j++;
      }
      out += formula.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    // Standalone [@Column] / [@[Column]] inside a table.
    if (ch === '[' && formula[i + 1] === '@') {
      const bracket = readBracket(formula, i);
      if (bracket && currentSheet && currentRow !== undefined) {
        const owner = currentSheet.tables.find(
          (t) => currentRow >= t.range.startRow && currentRow <= t.range.endRow,
        );
        if (owner) {
          out += resolveSpec(currentSheet, owner, bracket.inner, currentRow);
          i = bracket.end;
          continue;
        }
      }
      throw new Error('#REF!');
    }
    const ident = /^[A-Za-z_\\][A-Za-z0-9_.?\\]*/.exec(formula.slice(i));
    if (ident) {
      const name = ident[0];
      const after = i + name.length;
      const found = tables.find(({ table }) => sameName(table.name, name));
      if (found && formula[after] === '[') {
        const bracket = readBracket(formula, after);
        if (!bracket) throw new Error('#REF!');
        out += resolveSpec(found.sheet, found.table, bracket.inner, currentRow);
        i = bracket.end;
        continue;
      }
      if (found && formula[after] !== '(') {
        out += resolveSpec(found.sheet, found.table, '#Data', currentRow);
        i = after;
        continue;
      }
      out += name;
      i = after;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}
