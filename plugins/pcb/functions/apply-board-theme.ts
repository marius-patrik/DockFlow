import type { BoardTheme } from './board-appearance';
import type { BoardDesignSetup } from './board-setup';
import { normalizeAppearance } from './normalize-appearance';

export function applyBoardTheme(setup: BoardDesignSetup, theme: BoardTheme): BoardDesignSetup {
  return {
    ...setup,
    appearance: {
      ...normalizeAppearance(setup.appearance),
      themeId: theme.id,
      customColours: { ...theme.colours },
    },
  };
}
