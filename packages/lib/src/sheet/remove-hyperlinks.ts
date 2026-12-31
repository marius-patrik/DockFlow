import { clone } from '@dockflow/lib/sheet/sheet-links-clone';
import { intersects } from '@dockflow/lib/sheet/sheet-links-intersects';
import { pickSheet } from '@dockflow/lib/sheet/sheet-links-pick-sheet';
import { requireRange } from '@dockflow/lib/sheet/sheet-links-require-range';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

/** Remove hyperlinks intersecting a range (all on the sheet if omitted). */
export function removeHyperlinks(
  workbook: SheetWorkbook,
  input: { sheetName?: string | undefined; range?: string | undefined } = {},
): { workbook: SheetWorkbook; removed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, input.sheetName);
  const before = sheet.hyperlinks.length;
  if (input.range) {
    const range = requireRange(input.range);
    sheet.hyperlinks = sheet.hyperlinks.filter((l) => !intersects(l.range, range));
  } else {
    sheet.hyperlinks = [];
  }
  return { workbook: next, removed: before - sheet.hyperlinks.length };
}
