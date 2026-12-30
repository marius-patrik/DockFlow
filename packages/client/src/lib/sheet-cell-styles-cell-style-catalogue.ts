import { builtinCellStyles } from './builtin-cell-styles';
import { isDeletedBuiltIn } from './sheet-cell-styles-is-deleted-built-in';
import { mirrorPatch } from './sheet-cell-styles-mirror-patch';
import { sameName } from './sheet-cell-styles-same-name';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

function assignedCount(workbook: SheetWorkbook, name: string): number {
  let count = 0;
  for (const cells of Object.values(workbook.cellStyleAssignments)) {
    for (const assigned of Object.values(cells)) if (sameName(assigned, name)) count++;
  }
  return count;
}

/** Catalogue with per-style assignment counts (named-style procedures). */
export function cellStyleCatalogue(workbook?: SheetWorkbook) {
  const styles: (SheetCellStyle & { assigned: number })[] = [];
  const seen = new Set<string>();
  for (const builtIn of builtinCellStyles()) {
    if (workbook && isDeletedBuiltIn(workbook, builtIn.name)) continue;
    const defined = workbook?.cellStyles.find((style) => sameName(style.name, builtIn.name));
    const style = defined ?? builtIn;
    seen.add(style.name.toLowerCase());
    styles.push({
      ...mirrorPatch(structuredClone(style)),
      assigned: workbook ? assignedCount(workbook, style.name) : 0,
    });
  }
  for (const defined of workbook?.cellStyles ?? []) {
    if (seen.has(defined.name.toLowerCase())) continue;
    seen.add(defined.name.toLowerCase());
    styles.push({
      ...mirrorPatch(structuredClone(defined)),
      assigned: workbook ? assignedCount(workbook, defined.name) : 0,
    });
  }
  return { styles };
}
