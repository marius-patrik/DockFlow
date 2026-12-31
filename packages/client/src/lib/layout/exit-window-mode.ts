import { setWindowModeState } from './windows-set-window-mode-state';

export function exitWindowMode() {
  setWindowModeState(null);
}
