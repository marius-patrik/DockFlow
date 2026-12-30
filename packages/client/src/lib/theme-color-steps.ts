import type { SheetTheme } from '@dockflow/plugin-sheet/functions/sheet-model';
import { THEME_COLOR_SLOTS, THEME_TINT_STEPS } from '@dockflow/plugin-sheet/functions/sheet-themes';
import { resolveThemeColor } from './resolve-theme-color';

/** Slot colours plus their picker tint steps, for UI/MCP readouts. */
export function themeColorSteps(theme: SheetTheme) {
  return THEME_COLOR_SLOTS.map((slot) => ({
    slot,
    color: theme.colors[slot],
    steps: THEME_TINT_STEPS.map((tint) => ({ tint, color: resolveThemeColor(theme, slot, tint) })),
  }));
}
