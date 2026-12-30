import type { Direction } from './window-types';

/**
 * Modal move/resize modes (slice 10): proper-desktop keyboard modes,
 * i3-style. Enter a mode, arrows/hjkl nudge the active window
 * repeatedly, Enter/Escape leaves. Pure key interpretation;
 * layout.ts owns the listener and applies move/resize/swap.
 *
 * - move: floating windows translate; tiled windows swap with the
 *   directional neighbour (both peers, same gesture).
 * - resize: floating rect grows/shrinks; tiled split resizes.
 * - Shift = coarse step, plain = fine step.
 * - Tab switches move <-> resize without leaving the mode.
 * - Any other key is swallowed (mode owns the keyboard) except
 *   modifier-only presses, which pass through untouched.
 */

export type WindowModeKind = 'move' | 'resize';

export interface WindowModeState {
  kind: WindowModeKind;
  panelId: string;
}

export const WINDOW_MODE_FINE_STEP = 16;

export const WINDOW_MODE_COARSE_STEP = 64;

export type WindowModeAction =
  | { action: 'nudge'; direction: Direction; step: number }
  | { action: 'switch-kind'; kind: WindowModeKind }
  | { action: 'exit' }
  | { action: 'swallow' }
  | { action: 'pass' };
