import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { SheetPageSetup, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { PageSetupPatch } from '@dockflow/lib/sheet/sheet-page-setup';
import { clone } from '@dockflow/lib/sheet/sheet-page-setup-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-page-setup-pick-sheet';

function validateSetup(setup: SheetPageSetup): SheetPageSetup {
  const margins = setup.margins;
  for (const [key, value] of Object.entries(margins)) {
    if (!Number.isFinite(value) || value < 0 || value > 10)
      throw new Error(`Margin ${key} must be between 0 and 10 inches`);
  }
  // Excel keeps the header/footer inside the top/bottom margins.
  if (margins.header > margins.top) throw new Error('Header margin exceeds top margin');
  if (margins.footer > margins.bottom) throw new Error('Footer margin exceeds bottom margin');
  if (setup.scale < 10 || setup.scale > 400) throw new Error('Scale must be 10–400%');
  if (setup.fitToWidth < 0 || setup.fitToHeight < 0)
    throw new Error('Fit dimensions cannot be negative');
  if (setup.firstPageNumber !== undefined && setup.firstPageNumber < 0)
    throw new Error('First page number cannot be negative');
  setup.columnBreaks = [...new Set(setup.columnBreaks.filter((c) => c > 0))].sort((a, b) => a - b);
  return setup;
}

export function setPageSetup(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; patch: PageSetupPatch },
): { workbook: SheetWorkbook; setup: SheetPageSetup } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const { margins, ...rest } = options.patch;
  sheet.pageSetup = validateSetup({
    ...sheet.pageSetup,
    ...omitUndefined(rest),
    margins: { ...sheet.pageSetup.margins, ...omitUndefined(margins ?? {}) },
  });
  return { workbook: next, setup: structuredClone(sheet.pageSetup) };
}
