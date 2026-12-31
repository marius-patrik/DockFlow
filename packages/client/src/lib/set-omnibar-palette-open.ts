import { omnibarState } from './omnibar';
import { emitMode } from './omnibar-emit-mode';

/** Synced by CommandPalette: Cmd+K opens the palette over the current
 * context; closing it returns to that context (a Workspace context chosen
 * in the navigator select survives the palette). */
export function setOmnibarPaletteOpen(open: boolean) {
  if (omnibarState.paletteOpen === open) return;
  omnibarState.paletteOpen = open;
  emitMode();
}
