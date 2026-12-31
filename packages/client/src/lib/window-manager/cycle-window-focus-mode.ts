import { WINDOW_FOCUS_MODES, type WindowFocusMode } from './focus-policy';

export function cycleWindowFocusMode(current: WindowFocusMode): WindowFocusMode {
  const index = WINDOW_FOCUS_MODES.findIndex((mode) => mode.id === current);
  return WINDOW_FOCUS_MODES[(index + 1) % WINDOW_FOCUS_MODES.length]?.id ?? 'click';
}
