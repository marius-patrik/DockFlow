import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { OutlineAxis } from '@dockflow/plugin-sheet/functions/sheet-outline';
import { outlineGroups } from './outline-groups';
import { outlineInfo } from './outline-info';
import { applyHidden } from './sheet-outline-apply-hidden';
import { clone } from './sheet-outline-clone';
import { pickSheet } from './sheet-outline-pick-sheet';

/** Level buttons 1-8: show detail shallower than `level`, collapse the rest. */
export function showOutlineLevel(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; axis: OutlineAxis; level: number },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const level = Math.min(8, Math.max(1, Math.trunc(options.level)));
  const collapsed = outlineGroups(sheet, options.axis)
    .filter((g) => g.level >= level)
    .map((g) => g.summaryIndex);
  if (options.axis === 'rows') sheet.outline.collapsedRows = collapsed;
  else sheet.outline.collapsedColumns = collapsed;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}
