import { interpretWindowModeKey } from '@/lib/window-manager/interpret-window-mode-key';
import { activatePanelById } from './activate-panel-by-id';
import { exitWindowMode } from './exit-window-mode';
import { moveActiveWindow } from './move-active-window';
import { resizeActiveWindow } from './resize-active-window';
import { api } from './set-api';
import { swapWindowDirection } from './swap-window-direction';
import { setWindowModeState, windowModeState } from './windows-set-window-mode-state';

export function onWindowModeKeydown(event: KeyboardEvent) {
  const state = windowModeState;
  if (!state) return;
  const result = interpretWindowModeKey(state, event.key, event.shiftKey);
  if (result.action === 'pass') return;
  event.preventDefault();
  event.stopPropagation();
  if (result.action === 'exit') {
    exitWindowMode();
    return;
  }
  if (result.action === 'switch-kind') {
    setWindowModeState({ kind: result.kind, panelId: state.panelId });
    return;
  }
  if (result.action !== 'nudge') return;
  // Mode follows its window even if focus drifted; gone = exit.
  if (!api?.getPanel(state.panelId)) {
    exitWindowMode();
    return;
  }
  if (api.activePanel?.id !== state.panelId) activatePanelById(state.panelId);
  if (state.kind === 'resize') {
    resizeActiveWindow(result.direction, result.step);
  } else if (api.activePanel?.api.location.type === 'floating') {
    moveActiveWindow(result.direction, result.step);
  } else {
    swapWindowDirection(result.direction);
  }
}
