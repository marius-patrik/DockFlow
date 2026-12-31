import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-page-setup-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-page-setup-pick-sheet';

/** Insert/remove a manual break before 0-based row/column `index`. */
export function setPageBreak(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    axis: 'rows' | 'columns';
    index: number;
    present?: boolean | undefined;
  },
): { workbook: SheetWorkbook; rowBreaks: number[]; columnBreaks: number[] } {
  if (!Number.isInteger(options.index) || options.index < 1)
    throw new Error('Page break index must be a positive row/column number');
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const present = options.present !== false;
  const list = options.axis === 'rows' ? sheet.outline.rowBreaks : sheet.pageSetup.columnBreaks;
  const updated = present
    ? [...new Set([...list, options.index])].sort((a, b) => a - b)
    : list.filter((entry) => entry !== options.index);
  if (options.axis === 'rows') sheet.outline.rowBreaks = updated;
  else sheet.pageSetup.columnBreaks = updated;
  return {
    workbook: next,
    rowBreaks: [...sheet.outline.rowBreaks].sort((a, b) => a - b),
    columnBreaks: [...sheet.pageSetup.columnBreaks].sort((a, b) => a - b),
  };
}
