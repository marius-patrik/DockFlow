import type { BoardDesignSetup } from './board-setup';
import { themeColours } from './theme-colours';

export function exportBoardTheme(setup: BoardDesignSetup, name = 'Custom'): string {
  return JSON.stringify(
    { format: 'dockflow-board-theme', version: 1, name, colours: themeColours(setup) },
    null,
    2,
  );
}
