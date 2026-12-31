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

import type { Direction } from './window-types';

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

const DIRECTION_KEYS: Record<string, Direction> = {
  arrowleft: 'left',
  arrowright: 'right',
  arrowup: 'up',
  arrowdown: 'down',
  h: 'left',
  l: 'right',
  k: 'up',
  j: 'down',
};

const MODIFIER_KEYS = new Set(['shift', 'control', 'alt', 'meta', 'capslock']);

/** Interpret one keydown inside a window mode. Key is KeyboardEvent.key. */
export function interpretWindowModeKey(
  state: WindowModeState,
  key: string,
  shiftKey = false,
): WindowModeAction {
  const normalized = key.toLowerCase();
  if (MODIFIER_KEYS.has(normalized)) return { action: 'pass' };
  if (normalized === 'enter' || normalized === 'escape') return { action: 'exit' };
  if (normalized === 'tab') {
    return { action: 'switch-kind', kind: state.kind === 'move' ? 'resize' : 'move' };
  }
  const direction = DIRECTION_KEYS[normalized];
  if (direction) {
    return {
      action: 'nudge',
      direction,
      step: shiftKey ? WINDOW_MODE_COARSE_STEP : WINDOW_MODE_FINE_STEP,
    };
  }
  return { action: 'swallow' };
}

/** Entering the mode already active toggles it off; other kind switches. */
export function nextWindowModeState(
  current: WindowModeState | null,
  kind: WindowModeKind,
  panelId: string,
): WindowModeState | null {
  if (current && current.kind === kind && current.panelId === panelId) return null;
  return { kind, panelId };
}
