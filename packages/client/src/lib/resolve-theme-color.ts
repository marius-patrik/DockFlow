import type { SheetTheme, SheetThemeColorSlot } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyThemeTint } from './apply-theme-tint';

export function resolveThemeColor(theme: SheetTheme, slot: SheetThemeColorSlot, tint = 0): string {
  return applyThemeTint(theme.colors[slot], tint);
}
