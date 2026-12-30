import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { OutlineAxis } from '@dockflow/plugin-sheet/functions/sheet-outline';
import { outlineGroups } from './outline-groups';
import { outlineInfo } from './outline-info';
import { applyHidden } from './sheet-outline-apply-hidden';
import { clone } from './sheet-outline-clone';
import { pickSheet } from './sheet-outline-pick-sheet';

export function setGroupCollapsed(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    axis: OutlineAxis;
    summaryIndex: number;
    collapsed: boolean;
  },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const group = outlineGroups(sheet, options.axis).find(
    (g) => g.summaryIndex === options.summaryIndex,
  );
  if (!group) throw new Error(`No outline group summarised at ${options.summaryIndex}`);
  const list =
    options.axis === 'rows' ? sheet.outline.collapsedRows : sheet.outline.collapsedColumns;
  const updated = options.collapsed
    ? [...new Set([...list, options.summaryIndex])]
    : list.filter((i) => i !== options.summaryIndex);
  if (options.axis === 'rows') sheet.outline.collapsedRows = updated;
  else sheet.outline.collapsedColumns = updated;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}
