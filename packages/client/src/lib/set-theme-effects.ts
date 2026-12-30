import type { SheetTheme, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { customised } from './sheet-themes-customised';

export function setThemeEffects(
  workbook: SheetWorkbook,
  input: { effects: SheetTheme['effects']; name?: string | undefined },
) {
  return customised(workbook, { effects: input.effects, name: input.name });
}
