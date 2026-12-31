import { outlineGroups } from '@dockflow/lib/sheet/outline-groups';
import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet/sheet-outline';
import { applyHidden } from '@dockflow/lib/sheet/sheet-outline-apply-hidden';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { levelsOf } from '@dockflow/lib/sheet/sheet-outline-levels-of';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-outline-require-range';

export function shiftLevels(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
  delta: 1 | -1,
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  const start = options.axis === 'rows' ? range.startRow : range.startColumn;
  const end = options.axis === 'rows' ? range.endRow : range.endColumn;
  const levels = levelsOf(sheet, options.axis);
  let changed = 0;
  for (let i = start; i <= end; i++) {
    const current = levels[String(i)] ?? 0;
    const updated = Math.min(7, Math.max(0, current + delta));
    if (updated === current) continue;
    changed += 1;
    if (updated === 0) delete levels[String(i)];
    else levels[String(i)] = updated;
  }
  if (delta < 0) {
    // Drop collapse entries whose group no longer exists.
    const valid = new Set(outlineGroups(sheet, options.axis).map((g) => g.summaryIndex));
    if (options.axis === 'rows')
      sheet.outline.collapsedRows = sheet.outline.collapsedRows.filter((i) => valid.has(i));
    else
      sheet.outline.collapsedColumns = sheet.outline.collapsedColumns.filter((i) => valid.has(i));
  }
  applyHidden(sheet);
  return { workbook: next, changed, info: outlineInfo(next, options) };
}
