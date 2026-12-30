import {
  WINDOW_MODE_COARSE_STEP,
  WINDOW_MODE_FINE_STEP,
  type WindowModeAction,
  type WindowModeState,
} from './window-mode';
import type { Direction } from './window-types';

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
