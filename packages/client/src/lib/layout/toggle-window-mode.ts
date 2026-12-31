import { nextWindowModeState } from '@/lib/window-manager/next-window-mode-state';
import type { WindowModeKind } from '@/lib/window-manager/window-mode';
import { api } from './set-api';
import { setWindowModeState, windowModeState } from './windows-set-window-mode-state';

/** Enter (or toggle/switch) move/resize mode for the active window. */
export function toggleWindowMode(kind: WindowModeKind): boolean {
  const panelId = api?.activePanel?.id;
  if (!panelId) return false;
  setWindowModeState(nextWindowModeState(windowModeState, kind, panelId));
  return windowModeState !== null;
}
