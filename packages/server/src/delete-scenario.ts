import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function deleteScenario(
  workbook: SheetWorkbook,
  id: string,
): { workbook: SheetWorkbook; deleted: boolean } {
  const copy = structuredClone(workbook);
  const before = (copy.scenarios ?? []).length;
  copy.scenarios = (copy.scenarios ?? []).filter((s) => s.id !== id);
  return { workbook: copy, deleted: copy.scenarios.length < before };
}
