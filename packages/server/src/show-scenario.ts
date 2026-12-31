import type { SheetScenario, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';
import { withComputedValues } from './sheet-calc';
import { writeCell } from './sheet-what-if-write-cell';

/** Show a scenario: apply its changing values and recalculate. */
export function showScenario(
  workbook: SheetWorkbook,
  id: string,
): { workbook: SheetWorkbook; scenario: SheetScenario } {
  const scenario = (workbook.scenarios ?? []).find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario: ${id}`);
  const copy = structuredClone(workbook);
  for (const cell of scenario.changingCells) {
    const at = parseSheetRef(copy, cell.ref);
    writeCell(copy, { ...at, sheetId: scenario.sheetId }, { v: cell.value });
  }
  return { workbook: withComputedValues(copy), scenario };
}
