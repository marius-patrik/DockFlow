import type { SecondaryPanelLocation } from '@/store/app-store';
import { setAreaLocation } from './edge-actions-set-area-location';
import { panelArea } from './edge-areas';

export function setSecondaryPanelLocation(location: SecondaryPanelLocation) {
  setAreaLocation(panelArea, location);
}
