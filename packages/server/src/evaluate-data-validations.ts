import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { FormulaParser } from './sheet-formula-parser';
import { cellsIn } from './sheet-rules-cells-in';
import { compare } from './sheet-rules-compare';
import { shiftFormula } from './shift-formula';

function listValues(
  calc: SheetCalculator,
  workbook: SheetWorkbook,
  sheetId: string,
  formula: string,
): CellValue[] {
  const trimmed = formula.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed.slice(1, -1).split(',');
  const node = new FormulaParser(trimmed.replace(/^=/, '')).parse();
  void workbook;
  void sheetId;
  return calc.evaluateNode(node, sheetId);
}

export function evaluateDataValidations(workbook: SheetWorkbook) {
  const calc = new SheetCalculator(workbook);
  const invalid: {
    sheet: string;
    ref: string;
    value: CellValue;
    type: string;
    error?: string | undefined;
  }[] = [];
  for (const sheetId of workbook.sheetOrder) {
    const sheet = workbook.sheets[sheetId];
    if (!sheet) continue;
    for (const rule of sheet.dataValidations) {
      if (rule.type === 'any') continue;
      for (const cell of cellsIn(calc, sheetId, rule.range)) {
        if (cell.value === null || cell.value === '') {
          if (!rule.allowBlank)
            invalid.push({
              sheet: sheet.name,
              ref: cell.ref,
              value: cell.value,
              type: rule.type,
              error: rule.error,
            });
          continue;
        }
        let ok = true;
        try {
          const a = rule.formulae[0] ? calc.evaluateFormula(rule.formulae[0], sheetId) : null;
          const b = rule.formulae[1] ? calc.evaluateFormula(rule.formulae[1], sheetId) : undefined;
          if (rule.type === 'whole')
            ok =
              typeof cell.value === 'number' &&
              Number.isInteger(cell.value) &&
              (!rule.operator || compare(cell.value, rule.operator, a, b));
          else if (rule.type === 'decimal' || rule.type === 'date' || rule.type === 'time')
            ok =
              typeof cell.value === 'number' &&
              (!rule.operator || compare(cell.value, rule.operator, a, b));
          else if (rule.type === 'textLength')
            ok = !!rule.operator && compare(String(cell.value).length, rule.operator, a, b);
          else if (rule.type === 'list') {
            const list = listValues(calc, workbook, sheetId, rule.formulae[0] ?? '');
            ok = list.some((v) => String(v).toLowerCase() === String(cell.value).toLowerCase());
          } else if (rule.type === 'custom' && rule.formulae[0]) {
            const shifted = shiftFormula(
              rule.formulae[0],
              cell.row - rule.range.startRow,
              cell.col - rule.range.startColumn,
            );
            ok = calc.evaluateFormula(shifted, sheetId) === true;
          }
        } catch (error) {
          ignoreCaughtError(
            'evaluate data validations in sheet rules',
            error,
            'formula error reads as no match',
          );
          ok = false;
        }
        if (!ok)
          invalid.push({
            sheet: sheet.name,
            ref: cell.ref,
            value: cell.value,
            type: rule.type,
            error: rule.error,
          });
      }
    }
  }
  return invalid;
}
