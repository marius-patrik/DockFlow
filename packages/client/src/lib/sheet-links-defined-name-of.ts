import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function definedNameOf(workbook: SheetWorkbook, target: string): string | null {
  const found = workbook.definedNames.find(
    (d) => d.name.toLowerCase() === target.replace(/^#/, '').trim().toLowerCase(),
  );
  return found ? found.name : null;
}
