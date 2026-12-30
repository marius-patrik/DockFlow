import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { ComputedCell } from './part-01';
import { SheetCalculator } from './part-02';

export function calculateWorkbook(workbook: SheetWorkbook): ComputedCell[] {
  return new SheetCalculator(workbook).calculateAll();
}
