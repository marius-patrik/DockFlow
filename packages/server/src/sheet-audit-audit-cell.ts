import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { AuditCell } from './sheet-audit';
import { refOf } from './sheet-audit-ref-of';
import type { CellValue, SheetCalculator } from './sheet-calc';
import { FormulaError } from './sheet-formula-parser';

export function auditCell(
  wb: SheetWorkbook,
  calc: SheetCalculator,
  sheetId: string,
  row: number,
  col: number,
  level: number,
): AuditCell {
  const sheet = wb.sheets[sheetId];
  const cell = sheet?.cellData[String(row)]?.[String(col)];
  let value: CellValue = null;
  let error: string | undefined;
  try {
    value = calc.cellValue(sheetId, row, col);
  } catch (e) {
    error = e instanceof FormulaError ? e.code : '#VALUE!';
  }
  return {
    sheet: sheet?.name ?? sheetId,
    sheetId,
    row,
    col,
    ref: refOf(row, col),
    ...(cell?.f ? { formula: cell.f } : {}),
    value,
    ...(error ? { error } : {}),
    level,
  };
}
