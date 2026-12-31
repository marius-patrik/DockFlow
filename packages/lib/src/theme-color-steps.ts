import { resolveThemeColor } from '@dockflow/lib/resolve-theme-color';
import type { SheetTheme } from '@dockflow/lib/sheet/sheet-model';
import { THEME_COLOR_SLOTS, THEME_TINT_STEPS } from '@dockflow/lib/sheet/sheet-themes';

/** Slot colours plus their picker tint steps, for UI/MCP readouts. */
export function themeColorSteps(theme: SheetTheme) {
  return THEME_COLOR_SLOTS.map((slot) => ({
    slot,
    color: theme.colors[slot],
    steps: THEME_TINT_STEPS.map((tint) => ({ tint, color: resolveThemeColor(theme, slot, tint) })),
  }));
}
