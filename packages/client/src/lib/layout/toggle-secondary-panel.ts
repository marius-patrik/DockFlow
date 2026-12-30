import { toggleArea } from './edge-actions-toggle-area';
import { panelArea } from './edge-areas';

export function toggleSecondaryPanel() {
  toggleArea(panelArea);
}
