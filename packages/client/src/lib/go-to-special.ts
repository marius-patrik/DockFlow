import {
  ERROR_VALUES,
  type SheetCellTypeFilter,
  type SheetGoToSpecialKind,
  type SheetGoToSpecialResult,
  type SheetGoToTarget,
} from '@dockflow/plugin-sheet/functions/sheet-find-replace';
import type {
  SheetCell,
  SheetWorkbook,
  SheetWorksheet,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { cellRef } from './cell-ref';
import { locatedCells } from './sheet-find-replace-located-cells';
import { parseRef } from './sheet-find-replace-parse-ref';
import { rangeRef } from './sheet-find-replace-range-ref';
import { sheetByName } from './sheet-find-replace-sheet-by-name';

function cellType(cell: SheetCell): SheetCellTypeFilter | null {
  if (cell.v === undefined || cell.v === null || cell.v === '') return null;
  if (typeof cell.v === 'number') return 'number';
  if (typeof cell.v === 'boolean') return 'logical';
  if (ERROR_VALUES.has(String(cell.v))) return 'error';
  return 'text';
}

function usedRange(sheet: SheetWorksheet): SheetGoToTarget['range'] | null {
  let maxRow = -1;
  let maxColumn = -1;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    for (const colKey of Object.keys(cols)) {
      maxRow = Math.max(maxRow, Number(rowKey));
      maxColumn = Math.max(maxColumn, Number(colKey));
    }
  }
  if (maxRow < 0) return null;
  return { startRow: 0, startColumn: 0, endRow: maxRow, endColumn: maxColumn };
}

function formulaRefs(
  formula: string,
): { sheet?: string | undefined; range: SheetGoToTarget['range'] }[] {
  const out: { sheet?: string | undefined; range: SheetGoToTarget['range'] }[] = [];
  const re =
    /(?:('(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_.]*)!)?\$?([A-Za-z]{1,3})\$?(\d{1,7})(?::\$?([A-Za-z]{1,3})\$?(\d{1,7}))?/g;
  for (const m of formula.replace(/"[^"]*"/g, '""').matchAll(re)) {
    // Skip function names like LOG10( — a ref is never followed by "(".
    const after = formula[m.index + m[0].length];
    if (after === '(') continue;
    const range = parseRef(m[0].slice(m[0].lastIndexOf('!') + 1));
    if (!range) continue;
    out.push({
      sheet: m[1]?.replace(/^'|'$/g, '').replace(/''/g, "'"),
      range,
    });
  }
  return out;
}

export function goToSpecial(
  workbook: SheetWorkbook,
  options: {
    kind: SheetGoToSpecialKind;
    sheetName?: string | undefined;
    ref?: string | undefined;
    types?: SheetCellTypeFilter[] | undefined;
  },
): SheetGoToSpecialResult {
  const sheet =
    (options.sheetName && sheetByName(workbook, options.sheetName)) ||
    workbook.sheets[workbook.sheetOrder[0] ?? ''];
  if (!sheet) return { sheet: '', refs: [] };
  const anchor = options.ref
    ? (parseRef(options.ref) ?? { startRow: 0, startColumn: 0, endRow: 0, endColumn: 0 })
    : { startRow: 0, startColumn: 0, endRow: 0, endColumn: 0 };
  const refs: string[] = [];
  const push = (row: number, column: number) => refs.push(cellRef(row, column));
  const sortRefs = () =>
    refs.sort((a, b) => {
      const pa = parseRef(a)!;
      const pb = parseRef(b)!;
      return pa.startRow - pb.startRow || pa.startColumn - pb.startColumn;
    });

  switch (options.kind) {
    case 'constants':
    case 'formulas': {
      for (const { row, column, cell } of locatedCells(workbook, sheet.name)) {
        const isFormula = Boolean(cell.f);
        if (options.kind === 'formulas' ? !isFormula : isFormula) continue;
        const type = cellType(cell);
        if (!type) continue;
        if (options.types?.length && !options.types.includes(type)) continue;
        push(row, column);
      }
      break;
    }
    case 'blanks': {
      const used = usedRange(sheet);
      if (used)
        for (let r = used.startRow; r <= used.endRow; r++)
          for (let c = used.startColumn; c <= used.endColumn; c++) {
            const cell = sheet.cellData[String(r)]?.[String(c)];
            if (!cell || cell.v === undefined || cell.v === null || cell.v === '') push(r, c);
          }
      break;
    }
    case 'lastCell': {
      const used = usedRange(sheet);
      if (used) push(used.endRow, used.endColumn);
      return { sheet: sheet.name, refs, range: used ?? undefined };
    }
    case 'currentRegion': {
      // Expand from the anchor while bordering rows/columns hold data.
      let { startRow, startColumn, endRow, endColumn } = anchor;
      const rowHas = (r: number, c0: number, c1: number) =>
        Object.keys(sheet.cellData[String(r)] ?? {}).some(
          (c) => Number(c) >= c0 && Number(c) <= c1,
        );
      const colHas = (c: number, r0: number, r1: number) =>
        Object.entries(sheet.cellData).some(
          ([r, cols]) =>
            Number(r) >= r0 &&
            Number(r) <= r1 &&
            typeof cols === 'object' &&
            cols !== null &&
            String(c) in cols,
        );
      let grew = true;
      while (grew) {
        grew = false;
        if (startRow > 0 && rowHas(startRow - 1, startColumn, endColumn)) {
          startRow--;
          grew = true;
        }
        if (rowHas(endRow + 1, startColumn, endColumn)) {
          endRow++;
          grew = true;
        }
        if (startColumn > 0 && colHas(startColumn - 1, startRow, endRow)) {
          startColumn--;
          grew = true;
        }
        if (colHas(endColumn + 1, startRow, endRow)) {
          endColumn++;
          grew = true;
        }
      }
      const range = { startRow, startColumn, endRow, endColumn };
      return { sheet: sheet.name, refs: [rangeRef(range)], range };
    }
    case 'rowDifferences':
    case 'columnDifferences': {
      const used = usedRange(sheet);
      if (used) {
        if (options.kind === 'rowDifferences') {
          const base = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)]?.v;
          for (let c = used.startColumn; c <= used.endColumn; c++) {
            if (c === anchor.startColumn) continue;
            if (sheet.cellData[String(anchor.startRow)]?.[String(c)]?.v !== base)
              push(anchor.startRow, c);
          }
        } else {
          const base = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)]?.v;
          for (let r = used.startRow; r <= used.endRow; r++) {
            if (r === anchor.startRow) continue;
            if (sheet.cellData[String(r)]?.[String(anchor.startColumn)]?.v !== base)
              push(r, anchor.startColumn);
          }
        }
      }
      break;
    }
    case 'precedents': {
      const cell = sheet.cellData[String(anchor.startRow)]?.[String(anchor.startColumn)];
      if (cell?.f)
        for (const { sheet: refSheet, range } of formulaRefs(cell.f)) {
          if (refSheet && refSheet.toLowerCase() !== sheet.name.toLowerCase()) {
            refs.push(`${refSheet}!${rangeRef(range)}`);
          } else {
            for (let r = range.startRow; r <= range.endRow && refs.length < 5000; r++)
              for (let c = range.startColumn; c <= range.endColumn && refs.length < 5000; c++)
                push(r, c);
          }
        }
      break;
    }
    case 'dependents': {
      for (const { sheet: s, row, column, cell } of locatedCells(workbook)) {
        if (!cell.f) continue;
        const hit = formulaRefs(cell.f).some(({ sheet: refSheet, range }) => {
          const targetSheet = refSheet ?? s.name;
          return (
            targetSheet.toLowerCase() === sheet.name.toLowerCase() &&
            anchor.startRow >= range.startRow &&
            anchor.startRow <= range.endRow &&
            anchor.startColumn >= range.startColumn &&
            anchor.startColumn <= range.endColumn
          );
        });
        if (hit)
          refs.push(
            s.name === sheet.name ? cellRef(row, column) : `${s.name}!${cellRef(row, column)}`,
          );
      }
      return { sheet: sheet.name, refs };
    }
    case 'conditionalFormats':
    case 'dataValidation': {
      const rules =
        options.kind === 'conditionalFormats' ? sheet.conditionalFormats : sheet.dataValidations;
      const seen = new Set<string>();
      for (const rule of rules)
        for (let r = rule.range.startRow; r <= rule.range.endRow; r++)
          for (let c = rule.range.startColumn; c <= rule.range.endColumn; c++) {
            const ref = cellRef(r, c);
            if (!seen.has(ref)) {
              seen.add(ref);
              refs.push(ref);
            }
          }
      break;
    }
  }
  sortRefs();
  return { sheet: sheet.name, refs: refs.slice(0, 5000) };
}
