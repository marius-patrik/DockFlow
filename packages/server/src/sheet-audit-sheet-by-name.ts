import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { FormulaError } from './sheet-formula-parser';

export function sheetByName(wb: SheetWorkbook, name?: string): string {
  if (!name) return wb.sheetOrder[0] ?? '';
  const id = wb.sheetOrder.find((s) => wb.sheets[s]?.name.toLowerCase() === name.toLowerCase());
  if (!id) throw new FormulaError('#REF!');
  return id;
}
