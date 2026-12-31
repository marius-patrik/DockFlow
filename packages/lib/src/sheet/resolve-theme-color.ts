import { applyThemeTint } from '@dockflow/lib/sheet/apply-theme-tint';
import type { SheetTheme, SheetThemeColorSlot } from '@dockflow/lib/sheet/sheet-model';

export function resolveThemeColor(theme: SheetTheme, slot: SheetThemeColorSlot, tint = 0): string {
  return applyThemeTint(theme.colors[slot], tint);
}
