import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetPageSetup, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-page-setup-clone';
import { pickSheet } from './sheet-page-setup-pick-sheet';

export function setHeaderFooter(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    patch: PartialUndefined<SheetPageSetup['headerFooter']>;
  },
): { workbook: SheetWorkbook; headerFooter: SheetPageSetup['headerFooter'] } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.pageSetup.headerFooter = {
    ...sheet.pageSetup.headerFooter,
    ...omitUndefined(options.patch),
  };
  return { workbook: next, headerFooter: structuredClone(sheet.pageSetup.headerFooter) };
}
