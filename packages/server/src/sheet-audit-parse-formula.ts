import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { expandStructuredReferences } from '@dockflow/plugin-sheet/functions/sheet-tables';
import { FormulaError, type FormulaNode, FormulaParser } from './sheet-formula-parser';

export function parseFormula(
  wb: SheetWorkbook,
  sheetId: string,
  row: number,
  formula: string,
): FormulaNode {
  const raw = formula.startsWith('=') ? formula.slice(1) : formula;
  let src = raw;
  try {
    src = expandStructuredReferences(raw, wb, sheetId, row);
  } catch {
    throw new FormulaError('#REF!');
  }
  return new FormulaParser(src).parse();
}
