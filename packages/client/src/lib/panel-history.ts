import { createPanelHistory } from './create-panel-history';

export interface PanelHistory {
  entries: string[];
  index: number;
}

export const PANEL_HISTORY_CAP = 100;

// Shell-wide singleton: App records, commands navigate.
/** Mutable shell history shared by the split panel-history units. */
export const panelHistoryState: { shellHistory: PanelHistory; navigating: boolean } = {
  shellHistory: createPanelHistory(),
  navigating: false,
};
export { navigateShellPanelHistory } from './navigate-shell-panel-history';
export { recordShellPanelActivation } from './record-shell-panel-activation';
