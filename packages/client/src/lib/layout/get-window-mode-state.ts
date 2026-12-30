import type { WindowModeState } from '@/lib/window-manager/window-mode';
import { windowModeState } from './windows-set-window-mode-state';

export function getWindowModeState(): WindowModeState | null {
  return windowModeState;
}
