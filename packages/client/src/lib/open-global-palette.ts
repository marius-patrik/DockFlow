import { setOmnibarGlobalMode } from './set-omnibar-global-mode';

/** Open the global command palette (existing dockflow:open-palette event). */
export function openGlobalPalette() {
  setOmnibarGlobalMode(true);
  window.dispatchEvent(new CustomEvent('dockflow:open-palette'));
}
