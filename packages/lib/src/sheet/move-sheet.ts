import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-structure-clone';
import { requireSheet } from '@dockflow/lib/sheet/sheet-structure-require-sheet';

export function moveSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; toIndex: number },
): { workbook: SheetWorkbook; index: number } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  const from = next.sheetOrder.indexOf(sheet.id);
  const to = Math.min(next.sheetOrder.length - 1, Math.max(0, Math.trunc(options.toIndex)));
  next.sheetOrder.splice(from, 1);
  next.sheetOrder.splice(to, 0, sheet.id);
  return { workbook: next, index: to };
}
