import type { SheetScenario, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseSheetRef } from './parse-sheet-ref';

/** Add or edit (upsert by id) a scenario; names are unique per sheet. */
export function upsertScenario(
  workbook: SheetWorkbook,
  scenario: SheetScenario,
): { workbook: SheetWorkbook; scenario: SheetScenario } {
  const copy = structuredClone(workbook);
  copy.scenarios ??= [];
  const clash = copy.scenarios.find(
    (s) =>
      s.id !== scenario.id &&
      s.sheetId === scenario.sheetId &&
      s.name.toLowerCase() === scenario.name.toLowerCase(),
  );
  if (clash) throw new Error(`Scenario name already exists: ${scenario.name}`);
  for (const cell of scenario.changingCells) {
    parseSheetRef(copy, cell.ref);
  }
  const index = copy.scenarios.findIndex((s) => s.id === scenario.id);
  if (index >= 0) copy.scenarios[index] = scenario;
  else copy.scenarios.push(scenario);
  return { workbook: copy, scenario };
}
