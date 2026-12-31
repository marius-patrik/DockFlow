import type { PanelHistory } from './panel-history';

export function createPanelHistory(): PanelHistory {
  return { entries: [], index: -1 };
}
