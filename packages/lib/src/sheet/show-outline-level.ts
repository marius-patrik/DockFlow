import { outlineGroups } from '@dockflow/lib/sheet/outline-groups';
import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet/sheet-outline';
import { applyHidden } from '@dockflow/lib/sheet/sheet-outline-apply-hidden';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';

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
