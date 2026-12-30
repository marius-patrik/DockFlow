import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetCalculation, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { calculationSettings } from './calculation-settings';
import { FormulaError } from './sheet-formula-parser';

export function setCalculationSettings(
  wb: SheetWorkbook,
  patch: PartialUndefined<SheetCalculation>,
): { workbook: SheetWorkbook; settings: SheetCalculation } {
  const settings = { ...calculationSettings(wb), ...omitUndefined(patch) };
  if (settings.maxIterations < 1 || settings.maxIterations > 32767)
    throw new FormulaError('#VALUE!');
  if (!(settings.maxChange > 0)) throw new FormulaError('#VALUE!');
  const workbook = structuredClone(wb);
  workbook.calculation = settings;
  return { workbook, settings };
}
