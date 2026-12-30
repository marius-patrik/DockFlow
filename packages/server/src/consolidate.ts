import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { CONSOLIDATE_FORMULA, type ConsolidateFunction, type ParsedRef } from './sheet-what-if';
import { writeCell } from './sheet-what-if-write-cell';

function aggregate(fn: ConsolidateFunction, values: number[]): number | null {
  if (values.length === 0) return null;
  switch (fn) {
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'average':
      return values.reduce((a, b) => a + b, 0) / values.length;
    case 'count':
      return values.length;
    case 'max':
      return Math.max(...values);
    case 'min':
      return Math.min(...values);
    case 'product':
      return values.reduce((a, b) => a * b, 1);
    case 'stdDev':
    case 'var': {
      if (values.length < 2) return null;
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1);
      return fn === 'var' ? variance : Math.sqrt(variance);
    }
  }
}

function parseRange(workbook: SheetWorkbook, input: string) {
  const [startText, endText] = input.split(':');
  if (!startText || !endText) throw new Error(`Invalid range: ${input}`);
  const start = parseSheetRef(workbook, startText);
  const end = parseSheetRef(
    workbook,
    endText.includes('!') ? endText : `'${start.sheetName.replace(/'/g, "''")}'!${endText}`,
  );
  if (end.sheetId !== start.sheetId) {
    throw new Error(`Range spans multiple sheets (3D ranges unsupported): ${input}`);
  }
  return {
    sheetId: start.sheetId,
    sheetName: start.sheetName,
    startRow: Math.min(start.row, end.row),
    endRow: Math.max(start.row, end.row),
    startCol: Math.min(start.col, end.col),
    endCol: Math.max(start.col, end.col),
  };
}

/** Excel Consolidate: aggregate source ranges by position or labels. */
export function consolidate(
  workbook: SheetWorkbook,
  input: {
    function: ConsolidateFunction;
    references: string[];
    destination: string;
    topRow?: boolean | undefined;
    leftColumn?: boolean | undefined;
    createLinks?: boolean | undefined;
  },
): { workbook: SheetWorkbook; rows: number; columns: number } {
  if (input.references.length === 0) throw new Error('Consolidate needs at least one reference');
  const dest = parseSheetRef(workbook, input.destination);
  const ranges = input.references.map((ref) => parseRange(workbook, ref));
  const calc = new SheetCalculator(workbook);
  const valueAt = (sheetId: string, row: number, col: number): CellValue => {
    try {
      return calc.cellValue(sheetId, row, col);
    } catch (error) {
      ignoreCaughtError(
        'value at in sheet what if',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  };
  // Key each source cell by (rowLabel, colLabel) or position.
  const buckets = new Map<string, { values: number[]; refs: string[] }>();
  const rowKeys: string[] = [];
  const colKeys: string[] = [];
  for (const range of ranges) {
    for (let r = range.startRow; r <= range.endRow; r += 1) {
      for (let c = range.startCol; c <= range.endCol; c += 1) {
        if (input.topRow && r === range.startRow) continue;
        if (input.leftColumn && c === range.startCol) continue;
        const rowKey = input.leftColumn
          ? String(valueAt(range.sheetId, r, range.startCol) ?? '')
          : String(r - range.startRow);
        const colKey = input.topRow
          ? String(valueAt(range.sheetId, range.startRow, c) ?? '')
          : String(c - range.startCol);
        if (!rowKeys.includes(rowKey)) rowKeys.push(rowKey);
        if (!colKeys.includes(colKey)) colKeys.push(colKey);
        const key = `${rowKey}\u0000${colKey}`;
        const bucket = buckets.get(key) ?? { values: [], refs: [] };
        const value = valueAt(range.sheetId, r, c);
        if (typeof value === 'number') bucket.values.push(value);
        bucket.refs.push(`'${range.sheetName.replace(/'/g, "''")}'!${columnLetters(c)}${r + 1}`);
        buckets.set(key, bucket);
      }
    }
  }
  const copy = structuredClone(workbook);
  const labelOffset = input.leftColumn ? 1 : 0;
  const headerOffset = input.topRow ? 1 : 0;
  if (input.topRow) {
    colKeys.forEach((key, i) => {
      writeCell(copy, { ...dest, col: dest.col + labelOffset + i }, { v: key });
    });
  }
  rowKeys.forEach((rowKey, r) => {
    if (input.leftColumn) {
      writeCell(copy, { ...dest, row: dest.row + headerOffset + r }, { v: rowKey });
    }
    colKeys.forEach((colKey, c) => {
      const bucket = buckets.get(`${rowKey}\u0000${colKey}`);
      const target: ParsedRef = {
        ...dest,
        row: dest.row + headerOffset + r,
        col: dest.col + labelOffset + c,
        ref: '',
      };
      const value = bucket ? aggregate(input.function, bucket.values) : null;
      if (input.createLinks && bucket && bucket.refs.length > 0) {
        writeCell(copy, target, {
          f: `=${CONSOLIDATE_FORMULA[input.function]}(${bucket.refs.join(',')})`,
          v: value,
        });
      } else {
        writeCell(copy, target, { v: value });
      }
    });
  });
  return { workbook: copy, rows: rowKeys.length, columns: colKeys.length };
}
