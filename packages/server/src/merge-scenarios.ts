import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Merge scenarios from another workbook; name collisions renamed. */
export function mergeScenarios(
  workbook: SheetWorkbook,
  other: SheetWorkbook,
): { workbook: SheetWorkbook; merged: number } {
  const copy = structuredClone(workbook);
  copy.scenarios ??= [];
  let merged = 0;
  for (const incoming of other.scenarios ?? []) {
    let name = incoming.name;
    let suffix = 2;
    while (
      copy.scenarios.some(
        (s) => s.sheetId === incoming.sheetId && s.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      name = `${incoming.name} (${suffix})`;
      suffix += 1;
    }
    copy.scenarios.push({
      ...structuredClone(incoming),
      id: `scenario-${Date.now().toString(36)}-${merged}`,
      name,
    });
    merged += 1;
  }
  return { workbook: copy, merged };
}
