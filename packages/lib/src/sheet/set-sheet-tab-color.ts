import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { requireSheet } from '@dockflow/lib/sheet/sheet-structure-require-sheet';

export function setSheetTabColor(
  workbook: SheetWorkbook,
  options: { sheetName: string; color?: string | undefined },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (options.color === undefined || options.color === '') delete sheet.tabColor;
  else {
    if (!/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(options.color)) {
      throw new Error(`Invalid tab colour: ${options.color}`);
    }
    sheet.tabColor = options.color;
  }
  return { workbook: next, sheetName: sheet.name };
}
