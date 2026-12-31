import type { SheetTheme, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { customised } from '@dockflow/lib/sheet/sheet-themes-customised';

export function setThemeEffects(
  workbook: SheetWorkbook,
  input: { effects: SheetTheme['effects']; name?: string | undefined },
) {
  return customised(workbook, { effects: input.effects, name: input.name });
}
