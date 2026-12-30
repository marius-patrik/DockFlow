import { LAYER_COLOURS } from './board';
import { BOARD_THEMES, type BoardTheme } from './board-appearance';
import type { BoardDesignSetup } from './board-setup';
import { normalizeAppearance } from './normalize-appearance';

export function themeColours(setup: BoardDesignSetup): Record<string, string> {
  const appearance = normalizeAppearance(setup.appearance);
  const theme =
    BOARD_THEMES.find((entry) => entry.id === appearance.themeId) ??
    (BOARD_THEMES[0] as BoardTheme);
  return { ...LAYER_COLOURS, ...theme.colours, ...appearance.customColours };
}
