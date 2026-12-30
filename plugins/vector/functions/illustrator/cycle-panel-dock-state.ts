import type { PanelDockState } from './workspace';

export function cyclePanelDockState(state: PanelDockState): PanelDockState {
  return state === 'docked' ? 'floating' : state === 'floating' ? 'collapsed-icons' : 'docked';
}
