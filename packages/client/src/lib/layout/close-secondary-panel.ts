import { closeArea } from './edge-actions-close-area';
import { panelArea } from './edge-areas';

export function closeSecondaryPanel() {
  closeArea(panelArea);
}
