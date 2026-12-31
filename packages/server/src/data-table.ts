import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import type { DataTableInput, ParsedRef } from './sheet-what-if';
import { evaluateWith } from './sheet-what-if-evaluate-with';
import { writeCell } from './sheet-what-if-write-cell';

/**
 * Excel Data Table: one-variable (row or column input) or two-variable.
 * Body cells carry `=TABLE(rowInput,columnInput)` formulas with computed
 * values, so Automatic Except Data Tables applies to them.
 */
export function dataTable(
  workbook: SheetWorkbook,
  input: DataTableInput,
): { workbook: SheetWorkbook; cells: number } {
  const resultAt = parseSheetRef(workbook, input.resultCell);
  const dest = parseSheetRef(workbook, input.destination);
  const rowInput = input.rowInputCell ? parseSheetRef(workbook, input.rowInputCell) : null;
  const colInput = input.columnInputCell ? parseSheetRef(workbook, input.columnInputCell) : null;
  if (!rowInput && !colInput) throw new Error('Data Table needs a row and/or column input cell');
  const rowValues = rowInput ? (input.rowValues ?? []) : [];
  const columnValues = colInput ? (input.columnValues ?? []) : [];
  if (rowInput && rowValues.length === 0) throw new Error('Row input values are empty');
  if (colInput && columnValues.length === 0) throw new Error('Column input values are empty');
  const copy = structuredClone(workbook);
  const at = (row: number, col: number): ParsedRef => ({
    ...dest,
    row: dest.row + row,
    col: dest.col + col,
    ref: `${columnLetters(dest.col + col)}${dest.row + row + 1}`,
  });
  // Qualify refs that point off the destination sheet, quoting sheet
  // names the way parseSheetRef expects them back.
  const qualified = (atRef: ParsedRef) =>
    atRef.sheetId === dest.sheetId
      ? atRef.ref
      : `'${atRef.sheetName.replace(/'/g, "''")}'!${atRef.ref}`;
  writeCell(copy, at(0, 0), {
    f: `=${qualified(resultAt)}`,
    v: evaluateWith(workbook, [], resultAt),
  });
  rowValues.forEach((value, i) => {
    writeCell(copy, at(0, i + 1), { v: value });
  });
  columnValues.forEach((value, i) => {
    writeCell(copy, at(i + 1, 0), { v: value });
  });
  const tableFormula = `=TABLE(${rowInput ? qualified(rowInput) : ''},${colInput ? qualified(colInput) : ''})`;
  let cells = 0;
  const rows = colInput ? columnValues : [null];
  const cols = rowInput ? rowValues : [null];
  rows.forEach((columnValue, r) => {
    cols.forEach((rowValue, c) => {
      const overrides: { at: ParsedRef; value: number }[] = [];
      if (rowInput && rowValue !== null) overrides.push({ at: rowInput, value: rowValue });
      if (colInput && columnValue !== null) overrides.push({ at: colInput, value: columnValue });
      const value = evaluateWith(workbook, overrides, resultAt);
      // One-variable column table: results in the column right of inputs;
      // one-variable row table: results in the row below inputs.
      const target =
        rowInput && colInput ? at(r + 1, c + 1) : colInput ? at(r + 1, 1) : at(1, c + 1);
      writeCell(copy, target, { f: tableFormula, v: value });
      cells += 1;
    });
  });
  return { workbook: copy, cells };
}
