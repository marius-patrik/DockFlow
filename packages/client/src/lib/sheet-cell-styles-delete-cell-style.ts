import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { findCellStyle } from './find-cell-style';
import { normalizeCellStyleName } from './normalize-cell-style-name';
import { builtInStyle } from './sheet-cell-styles-built-in-style';
import { isDeletedBuiltIn } from './sheet-cell-styles-is-deleted-built-in';
import { sameName } from './sheet-cell-styles-same-name';

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; unassigned: number } {
  const name = normalizeCellStyleName(options.name);
  if (sameName(name, 'Normal')) throw new Error('The Normal style cannot be deleted');
  const style = findCellStyle(workbook, name);
  if (!style) throw new Error(`Cell style not found: ${name}`);
  const next = structuredClone(workbook);
  next.cellStyles = next.cellStyles.filter((s) => !sameName(s.name, style.name));
  const builtIn = builtInStyle(style.name);
  if (builtIn && !isDeletedBuiltIn(next, builtIn.name)) {
    next.deletedBuiltInCellStyles.push(builtIn.name);
  }
  let unassigned = 0;
  for (const [sheetId, cells] of Object.entries(next.cellStyleAssignments)) {
    for (const [key, assigned] of Object.entries(cells)) {
      if (sameName(assigned, style.name)) {
        delete cells[key];
        unassigned++;
      }
    }
    if (!Object.keys(cells).length) delete next.cellStyleAssignments[sheetId];
  }
  // Cells keep their direct formatting (Excel behaviour).
  return { workbook: next, unassigned };
}
