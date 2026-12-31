import { WINDOW_FOCUS_MODES, type WindowFocusMode } from './focus-policy';

export function isWindowFocusMode(value: unknown): value is WindowFocusMode {
  return WINDOW_FOCUS_MODES.some((mode) => mode.id === value);
}
