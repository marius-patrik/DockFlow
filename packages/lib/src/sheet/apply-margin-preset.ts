import { setPageSetup } from '@dockflow/lib/sheet/set-page-setup';
import type { SheetPageSetup, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { MARGIN_PRESETS, type MarginPreset } from '@dockflow/lib/sheet/sheet-page-setup';

export function applyMarginPreset(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; preset: MarginPreset },
): { workbook: SheetWorkbook; setup: SheetPageSetup } {
  return setPageSetup(workbook, {
    sheetName: options.sheetName,
    patch: { margins: { ...MARGIN_PRESETS[options.preset] } },
  });
}
