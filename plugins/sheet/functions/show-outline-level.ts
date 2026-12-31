import { outlineGroups } from '@dockflow/lib/outline-groups';
import { outlineInfo } from '@dockflow/lib/outline-info';
import { clone } from '@dockflow/lib/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet-outline-pick-sheet';
import type { SheetWorkbook } from './sheet-model';
import type { OutlineAxis } from './sheet-outline';
import { applyHidden } from './sheet-outline-apply-hidden';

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
