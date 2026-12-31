import type { WindowModeState } from '@/lib/window-manager/window-mode';
import { windowModeListeners } from './windows';
import { onWindowModeKeydown } from './windows-on-window-mode-keydown';

/**
 * Modal move/resize mode (slice 10): arrows/hjkl nudge repeatedly,
 * Shift = coarse, Tab switches kind, Enter/Escape exits. Move on a
 * tiled window swaps with the neighbour; on floating it translates.
 * The mode owns the keyboard (capture) until it exits; entering the
 * same kind again toggles off. State is transient, never persisted.
 */
export let windowModeState: WindowModeState | null = null;

export function setWindowModeState(next: WindowModeState | null) {
  if (windowModeState === next) return;
  windowModeState = next;
  if (next) window.addEventListener('keydown', onWindowModeKeydown, true);
  else window.removeEventListener('keydown', onWindowModeKeydown, true);
  for (const listener of windowModeListeners) listener();
}
