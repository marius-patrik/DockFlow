import {
  defaultCalculation,
  type SheetCalculation,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';

export function calculationSettings(wb: SheetWorkbook): SheetCalculation {
  return { ...defaultCalculation(), ...(wb.calculation ?? {}) };
}
