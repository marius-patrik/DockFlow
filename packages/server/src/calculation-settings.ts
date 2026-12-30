import {
  defaultCalculation,
  type SheetCalculation,
  type SheetWorkbook,
} from '@dockflow/client/lib/sheet-model';

export function calculationSettings(wb: SheetWorkbook): SheetCalculation {
  return { ...defaultCalculation(), ...(wb.calculation ?? {}) };
}
