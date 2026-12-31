import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { requireSheet } from '@dockflow/lib/sheet/sheet-structure-require-sheet';

export function setSheetHidden(
  workbook: SheetWorkbook,
  options: { sheetName: string; state: 'visible' | 'hidden' | 'veryHidden' },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (options.state !== 'visible') {
    const visible = Object.values(next.sheets).filter((s) => !s.hidden && s.id !== sheet.id);
    if (visible.length === 0) {
      throw new Error('A workbook must contain at least one visible sheet');
    }
  }
  sheet.hidden = options.state === 'visible' ? 0 : options.state === 'hidden' ? 1 : 2;
  return { workbook: next, sheetName: sheet.name };
}
