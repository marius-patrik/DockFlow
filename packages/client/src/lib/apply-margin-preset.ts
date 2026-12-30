import type { SheetPageSetup, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import {
  MARGIN_PRESETS,
  type MarginPreset,
} from '@dockflow/plugin-sheet/functions/sheet-page-setup';
import { setPageSetup } from './set-page-setup';

export function applyMarginPreset(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; preset: MarginPreset },
): { workbook: SheetWorkbook; setup: SheetPageSetup } {
  return setPageSetup(workbook, {
    sheetName: options.sheetName,
    patch: { margins: { ...MARGIN_PRESETS[options.preset] } },
  });
}
