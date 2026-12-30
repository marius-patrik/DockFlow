import type { SheetCell } from '@dockflow/plugin-sheet/functions/sheet-model';
import type ExcelJS from 'exceljs';
import { excelCellStyle } from './excel-cell-style';

export function excelCellToSheetCell(cell: ExcelJS.Cell): SheetCell | null {
  const value = cell.value;
  const out: SheetCell = {};
  if (value !== null && typeof value === 'object' && 'formula' in value) {
    out.f = `=${value.formula}`;
    const result = (value as ExcelJS.CellFormulaValue).result;
    if (typeof result === 'number' || typeof result === 'string' || typeof result === 'boolean') {
      out.v = result;
    }
  } else if (value instanceof Date) {
    out.v = value.getTime() / 86_400_000 + 25_569;
    out.t = 2;
    if (!cell.numFmt || cell.numFmt === 'General') out.s = { n: { pattern: 'yyyy-mm-dd' } };
  } else if (typeof value === 'number') {
    out.v = value;
    out.t = 2;
  } else if (typeof value === 'boolean') {
    out.v = value;
    out.t = 3;
  } else if (typeof value === 'string' && value !== '') {
    out.v = value;
    out.t = 1;
  } else if (value !== null && typeof value === 'object' && 'richText' in value) {
    out.v = (value as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join('');
    out.t = 1;
  } else if (value !== null && typeof value === 'object' && 'text' in value) {
    out.v = String((value as ExcelJS.CellHyperlinkValue).text ?? '');
    out.t = 1;
  }
  const style = excelCellStyle(cell);
  if (style) out.s = { ...(typeof out.s === 'object' ? out.s : {}), ...style };
  return out.v !== undefined || out.f || out.s ? out : null;
}
