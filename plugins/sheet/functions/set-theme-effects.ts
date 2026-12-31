import type { SheetTheme, SheetWorkbook } from './sheet-model';
import { customised } from './sheet-themes-customised';

export function setThemeEffects(
  workbook: SheetWorkbook,
  input: { effects: SheetTheme['effects']; name?: string | undefined },
) {
  return customised(workbook, { effects: input.effects, name: input.name });
}
